'use strict';

require('dotenv').config();

const path=require('node:path');
const crypto=require('node:crypto');
const express=require('express');
const mysql=require('mysql2/promise');
const session=require('express-session');

const MySQLStore=require('express-mysql-session')(session);

const argon2=require('argon2');
const helmet=require('helmet');

const {rateLimit}=require('express-rate-limit');

const V=require('./validation');

const config={
    host:process.env.DB_HOST||'127.0.0.1',
    port:Number(process.env.DB_PORT||3306),
    user:process.env.DB_USER||'root',
    password:process.env.DB_PASSWORD||'',
    database:process.env.DB_NAME||'uml_editor',
    charset:'utf8mb4'
};

const secret=process.env.SESSION_SECRET||'';

const production=process.env.NODE_ENV==='production';

const secure=production||
    process.env.COOKIE_SECURE==='true';

if(secret.length<32||secret.includes('CAMBIAR')){

    console.error(
        'Configura SESSION_SECRET en .env (mínimo 32 caracteres aleatorios).'
    );

    process.exit(1);
}

const pool=mysql.createPool({
    ...config,
    connectionLimit:10,
    dateStrings:true
});

const store=new MySQLStore({
    ...config,
    createDatabaseTable:true,
    expiration:86400000,
    clearExpired:true,
    checkExpirationInterval:900000
});

const app=express();

if(process.env.TRUST_PROXY==='1'){
    app.set('trust proxy',1);
}

app.disable('x-powered-by');

app.use(helmet({

    contentSecurityPolicy:{

        directives:{

            'img-src':[
                "'self'",
                'data:',
                'blob:'
            ],

            'upgrade-insecure-requests':
                production?[]:null
        }
    },

    strictTransportSecurity:
        production?undefined:false

}));

app.use(express.json({
    limit:'1mb'
}));

app.use(session({

    name:'uml.sid',

    secret,
    store,

    resave:false,
    saveUninitialized:false,

    cookie:{
        httpOnly:true,
        sameSite:'lax',
        secure,
        maxAge:86400000
    }
}));

app.use('/api',(req,res,next)=>{

    res.set('Cache-Control','no-store');

    next();
});

const wrap=fn=>(req,res,next)=>
    Promise.resolve(fn(req,res,next)).catch(next);

const token=()=>
    crypto.randomBytes(32).toString('hex');

const save=req=>new Promise((resolve,reject)=>
    req.session.save(e=>e?reject(e):resolve())
);

const regenerate=req=>new Promise((resolve,reject)=>
    req.session.regenerate(e=>e?reject(e):resolve())
);

// Autenticación.

async function account(req){

    if(!req.session.userId)return null;

    const [rows]=await pool.execute(
        `SELECT id,nombre,apellido,correo
         FROM usuarios
         WHERE id=?
         AND fecha_eliminacion IS NULL`,
        [req.session.userId]
    );

    return rows[0]||null;
}

const auth=wrap(async(req,res,next)=>{

    req.user=await account(req);

    if(!req.user){

        return res.status(401).json({
            error:'Inicia sesión para continuar.'
        });
    }

    next();
});

const csrf=(req,res,next)=>{

    const given=req.get('X-CSRF-Token')||'';

    const expected=req.session.csrf||'';

    if(
        !expected||
        !/^[a-f0-9]{64}$/.test(given)||
        !crypto.timingSafeEqual(
            Buffer.from(given,'utf8'),
            Buffer.from(expected,'utf8')
        )
    ){
        return res.status(403).json({
            error:'Sesión no válida. Recarga la página.'
        });
    }

    next();
};

app.get('/api/session',wrap(async(req,res)=>{

    if(!req.session.csrf){
        req.session.csrf=token();
    }

    const user=await account(req);

    if(!user){
        delete req.session.userId;
    }

    await save(req);

    res.json({
        user,
        csrf:req.session.csrf
    });
}));

app.use('/api',(req,res,next)=>
    ['GET','HEAD','OPTIONS'].includes(req.method)
        ?next()
        :csrf(req,res,next)
);

const authLimit=rateLimit({

    windowMs:15*60*1000,

    limit:25,

    standardHeaders:'draft-7',

    legacyHeaders:false,

    message:{
        error:'Demasiados intentos. Intenta en unos minutos.'
    }
});

const hashOptions={

    type:argon2.argon2id,

    memoryCost:19456,

    timeCost:2,

    parallelism:1
};

let dummyHash;

// Registro de usuarios.

app.post('/api/register',authLimit,wrap(async(req,res)=>{

    const b=req.body||{};

    const nombre=V.personName(b.nombre,'Nombre');

    const apellido=V.personName(b.apellido,'Apellido');

    const correo=V.email(b.correo);

    const password=V.password(b.password);

    const hash=await argon2.hash(
        password,
        hashOptions
    );

    let result;

    try{

        [result]=await pool.execute(
            `INSERT INTO usuarios
             (nombre,apellido,correo,password_hash)
             VALUES(?,?,?,?)`,
            [nombre,apellido,correo,hash]
        );

    }catch(e){

        if(e.code==='ER_DUP_ENTRY'){

            return res.status(409).json({
                error:'El correo ya está registrado en una cuenta activa.'
            });
        }

        throw e;
    }

    await regenerate(req);

    req.session.userId=result.insertId;

    req.session.csrf=token();

    await save(req);

    res.status(201).json({

        user:{
            id:result.insertId,
            nombre,
            apellido,
            correo
        },

        csrf:req.session.csrf
    });

}));

// Inicio de sesión.

app.post('/api/login',authLimit,wrap(async(req,res)=>{

    const b=req.body||{};

    const correo=V.email(b.correo);

    if(
        typeof b.password!=='string'||
        b.password.length>256
    ){
        return res.status(401).json({
            error:'Correo o contraseña incorrectos.'
        });
    }

    const [rows]=await pool.execute(
        `SELECT id,nombre,apellido,correo,password_hash
         FROM usuarios
         WHERE correo_activo=?
         AND fecha_eliminacion IS NULL
         LIMIT 1`,
        [correo]
    );

    const user=rows[0];

    const valid=await argon2.verify(
        user?.password_hash||dummyHash,
        b.password
    ).catch(()=>false);

    if(!user||!valid){

        return res.status(401).json({
            error:'Correo o contraseña incorrectos.'
        });
    }

    delete user.password_hash;

    await regenerate(req);

    req.session.userId=user.id;

    req.session.csrf=token();

    await save(req);

    res.json({
        user,
        csrf:req.session.csrf
    });

}));

// Cerrar sesión.

app.post('/api/logout',wrap(async(req,res)=>{

    await new Promise((resolve,reject)=>
        req.session.destroy(e=>e?reject(e):resolve())
    );

    res.clearCookie('uml.sid',{
        httpOnly:true,
        sameSite:'lax',
        secure
    });

    res.json({ok:true});

}));

// Obtener diagramas del usuario.

app.get('/api/diagrams',auth,wrap(async(req,res)=>{

    const [rows]=await pool.execute(
        `SELECT
            id,
            nombre,
            fecha_creacion,
            fecha_modificacion,
            COALESCE(
                JSON_UNQUOTE(
                    JSON_EXTRACT(contenido_json,'$.tipo')
                ),
                'componentes'
            ) AS tipo
         FROM diagramas
         WHERE usuario_id=?
         AND fecha_eliminacion IS NULL
         ORDER BY fecha_modificacion DESC,id DESC`,
        [req.user.id]
    );

    res.json(rows);

}));

// Crear un diagrama de cualquier tipo.

app.post('/api/diagrams',auth,wrap(async(req,res)=>{

    const name=V.string(
        req.body?.nombre,150,'Nombre'
    );

    const tipo=V.diagramType(req.body?.tipo);

    const content={
        version:1,
        tipo,
        nodes:[],
        edges:[]
    };

    const [r]=await pool.execute(
        `INSERT INTO diagramas
         (usuario_id,nombre,contenido_json)
         VALUES(?,?,?)`,
        [
            req.user.id,
            name,
            JSON.stringify(content)
        ]
    );

    res.status(201).json({
        id:r.insertId,
        nombre:name,
        tipo
    });

}));

// Obtener un diagrama individual.

app.get('/api/diagrams/:id',auth,wrap(async(req,res)=>{

    const id=V.id(req.params.id);

    const [rows]=await pool.execute(
        `SELECT
            id,
            nombre,
            contenido_json,
            fecha_creacion,
            fecha_modificacion
         FROM diagramas
         WHERE id=?
         AND usuario_id=?
         AND fecha_eliminacion IS NULL`,
        [
            id,
            req.user.id
        ]
    );

    if(!rows.length){

        return res.status(404).json({
            error:'Diagrama no encontrado.'
        });
    }

    const d=rows[0];

    if(typeof d.contenido_json==='string'){

        d.contenido_json=JSON.parse(
            d.contenido_json
        );
    }

    res.json(d);

}));

// Guardar un diagrama.

app.put('/api/diagrams/:id',auth,wrap(async(req,res)=>{

    const id=V.id(req.params.id);

    const name=V.string(
        req.body?.nombre,150,'Nombre'
    );

    const content=V.diagram(
        req.body?.contenido_json
    );

    const [r]=await pool.execute(
        `UPDATE diagramas
         SET nombre=?,contenido_json=?
         WHERE id=?
         AND usuario_id=?
         AND fecha_eliminacion IS NULL
         AND COALESCE(
            JSON_UNQUOTE(
                JSON_EXTRACT(contenido_json,'$.tipo')
            ),
            'componentes'
         )=?`,
        [
            name,
            JSON.stringify(content),
            id,
            req.user.id,
            V.diagramType(content.tipo)
        ]
    );

    if(!r.affectedRows){

        return res.status(404).json({
            error:'Diagrama no encontrado.'
        });
    }

    res.json({ok:true});

}));

// Eliminación lógica de diagramas.

app.delete('/api/diagrams/:id',auth,wrap(async(req,res)=>{

    const [r]=await pool.execute(
        `UPDATE diagramas
         SET fecha_eliminacion=CURRENT_TIMESTAMP
         WHERE id=?
         AND usuario_id=?
         AND fecha_eliminacion IS NULL`,
        [
            V.id(req.params.id),
            req.user.id
        ]
    );

    if(!r.affectedRows){

        return res.status(404).json({
            error:'Diagrama no encontrado.'
        });
    }

    res.json({ok:true});

}));

// Eliminación lógica de cuentas.

app.delete('/api/account',auth,authLimit,wrap(async(req,res)=>{

    const p=req.body?.password;

    if(typeof p!=='string'||p.length>256){

        return res.status(400).json({
            error:'Contraseña inválida.'
        });
    }

    const [rows]=await pool.execute(
        `SELECT password_hash
         FROM usuarios
         WHERE id=?
         AND fecha_eliminacion IS NULL`,
        [req.user.id]
    );

    if(
        !rows.length||
        !await argon2.verify(
            rows[0].password_hash,p
        ).catch(()=>false)
    ){
        return res.status(401).json({
            error:'Contraseña incorrecta.'
        });
    }

    await pool.execute(
        `UPDATE usuarios
         SET fecha_eliminacion=CURRENT_TIMESTAMP
         WHERE id=?
         AND fecha_eliminacion IS NULL`,
        [req.user.id]
    );

    await new Promise((resolve,reject)=>
        req.session.destroy(e=>e?reject(e):resolve())
    );

    res.clearCookie('uml.sid',{
        httpOnly:true,
        sameSite:'lax',
        secure
    });

    res.json({ok:true});

}));

// Archivos estáticos y gestión de errores.

app.use('/api',(req,res)=>res.status(404).json({
    error:'Ruta no encontrada.'
}));

app.use('/vendor/jspdf',express.static(
    path.join(__dirname,'../node_modules/jspdf/dist'),
    {index:false}
));

app.use(express.static(
    path.join(__dirname,'../public'),
    {index:'index.html'}
));

app.use((err,req,res,next)=>{

    if(res.headersSent)return next(err);

    const status=err.status||500;

    if(status>=500)console.error(err);

    res.status(status).json({

        error:status>=500
            ?'Ocurrió un error en el servidor.'
            :status===413
                ?'El diagrama es demasiado grande.'
                :err.message
    });
});

// Inicialización del servidor.

async function start(){

    try{

        await pool.execute(
            `SELECT
                id,nombre,apellido,correo,
                correo_activo,password_hash,fecha_eliminacion
             FROM usuarios LIMIT 0`
        );

        await pool.execute(
            `SELECT
                id,usuario_id,nombre,
                contenido_json,fecha_eliminacion
             FROM diagramas LIMIT 0`
        );

        await store.onReady();

        dummyHash=await argon2.hash(
            crypto.randomBytes(32).toString('hex'),
            hashOptions
        );

        const port=Number(process.env.PORT||3000);

        app.listen(port,()=>console.log(
            `NexoUML listo: http://localhost:${port}`
        ));

    }catch(e){

        console.error(
            'No se pudo iniciar. Revisa MySQL y .env:',
            e.message
        );

        if(e.code==='ER_BAD_FIELD_ERROR'){

            console.error(
                'Si actualizaste desde NexoUML 1.1, ejecuta database/migracion_1_2.sql en Workbench.'
            );
        }

        process.exit(1);
    }
}

start();