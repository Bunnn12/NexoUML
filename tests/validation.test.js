const {test}=require('node:test');
const assert=require('node:assert/strict');

const v=require('../src/validation');
const U=require('../public/js/uml-rules');
const CU=require('../public/js/usecase-rules');

const n=(id,type,parent=null)=>({
    id,type,parent,
    x:10,
    y:10,
    w:100,
    h:60,
    label:'Integración ñ',
    color:'#ffffff'
});

const edge=(type,source,target,id='new')=>({
    id,type,source,target,label:''
});

const base=()=>({
    version:1,
    nodes:[
        n('c','component'),
        n('a','provided','c'),
        n('b','required','d'),
        n('d','component')
    ],
    edges:[{
        id:'e',
        type:'assembly',
        source:'a',
        target:'b',
        label:'Servicio'
    }]
});

test('Valida nombres y correo',()=>{

    assert.equal(
        v.string('  María José  ',100,'Nombre'),
        'María José'
    );

    assert.equal(
        v.email('ABC@Ejemplo.mx'),
        'abc@ejemplo.mx'
    );

    assert.throws(()=>v.email('invalid'));

    assert.throws(()=>
        v.string('a'.repeat(101),100,'Nombre')
    );
});

test('Valida contraseña sin recortarla',()=>{

    assert.equal(
        v.password(' Mi clave larga! '),
        ' Mi clave larga! '
    );

    assert.throws(()=>v.password('abc'));
    assert.throws(()=>v.password('a'.repeat(129)));
});

test('Valida IDs MySQL',()=>{

    assert.equal(v.id('15'),15);

    for(const x of [
        '0','1 OR 1=1','4294967296','-2'
    ]){
        assert.throws(()=>v.id(x));
    }
});

test('Acepta diagrama y elimina propiedades desconocidas',()=>{

    const d=base();

    d.nodes[0].extra='foo';

    const out=v.diagram(d);

    assert.equal(out.nodes[0].label,'Integración ñ');
    assert.equal(out.nodes[0].extra,undefined);
    assert.equal(out.edges.length,1);
});

test('Rechaza IDs duplicados y extremos inexistentes',()=>{

    let d=base();

    d.nodes.push(n('a','note'));

    assert.throws(()=>v.diagram(d));

    d=base();

    d.edges[0].target='z';

    assert.throws(()=>v.diagram(d));
});

test('Rechaza ensamblaje y padre inválidos',()=>{

    let d=base();

    d.edges[0].target='c';

    assert.throws(()=>v.diagram(d));

    d=base();

    d.nodes[1].parent='b';

    assert.throws(()=>v.diagram(d));
});

test('Rechaza coordenadas y tamaños inválidos',()=>{

    let d=base();

    d.nodes[0].x=Infinity;

    assert.throws(()=>v.diagram(d));

    d=base();

    d.nodes[0].w=1601;

    assert.throws(()=>v.diagram(d));
});

test('Permite relaciones distintas, pero no duplicadas',()=>{

    const d=base();

    d.edges=[
        edge('dependency','c','d','dep'),
        edge('association','c','d','as')
    ];

    assert.equal(v.diagram(d).edges.length,2);

    d.edges.push(edge('dependency','c','d'));

    assert.throws(()=>v.diagram(d),/ya existe/);
});

test('Rechaza dependencias a notas y asociaciones a puertos',()=>{

    const d=base();

    d.nodes.push(
        n('note','note'),
        n('p','port','c')
    );

    d.edges=[edge('dependency','c','note')];

    assert.throws(()=>v.diagram(d));

    d.edges=[edge('association','c','p')];

    assert.throws(()=>v.diagram(d));
});

test('Acepta anotación y realización',()=>{

    const d=base();

    d.nodes.push(n('note','note'));

    d.edges.push(
        edge('annotation','note','c','ann'),
        edge('realization','c','d','real')
    );

    assert.equal(v.diagram(d).edges.length,3);
});

test('Rechaza puerto sin componente y delegación',()=>{

    const d=base();

    d.nodes.push(n('p','port'));

    assert.throws(()=>v.diagram(d),/puerto/);

    d.nodes.pop();

    d.edges.push(edge('delegation','c','d'));

    assert.throws(()=>v.diagram(d));
});

test('Permite guardar interfaces independientes',()=>{

    const d=base();

    d.edges=[];

    d.nodes[1].parent=null;

    assert.equal(
        v.diagram(d).nodes[1].parent,
        null
    );

    assert.match(
        U.diagramIssue(d,{complete:true}),
        /sin componente/
    );
});

test('Valida ensamblajes entre componentes distintos',()=>{

    let d=base();

    d.nodes[2].parent='c';

    assert.throws(()=>v.diagram(d),/distintos/);

    d=base();

    d.nodes[2].label='Otro';

    assert.throws(()=>v.diagram(d),/nombres/);

    d.nodes[1].label='';

    assert.equal(v.diagram(d).edges.length,1);

    d.nodes[1].parent=null;

    assert.throws(()=>v.diagram(d),/Asocia/);
});

test('Rechaza relaciones inversas duplicadas',()=>{

    let d=base();

    d.edges.push(edge('assembly','b','a'));

    assert.throws(()=>v.diagram(d),/ya existe/);

    d=base();

    d.edges=[
        edge('association','c','d','as'),
        edge('association','d','c')
    ];

    assert.throws(()=>v.diagram(d),/ya existe/);
});

test('Valida ubicación del puerto en el borde',()=>{

    const d=base();

    d.nodes.push({
        ...n('p','port','c'),
        x:3,y:30,w:14,h:14
    });

    assert.equal(v.diagram(d).nodes.length,5);

    d.nodes[4].x=50;

    assert.throws(()=>v.diagram(d),/borde/);
});

test('Acepta nombres válidos con Unicode',()=>{

    for(const x of [
        'María José',
        'De la Cruz',
        'O’Connor',
        'Anne-Marie',
        '李',
        'J. R.',
        'Iñaki',
        'Nguyễn'
    ]){
        assert.equal(v.personName(x),x);
    }

    assert.equal(
        v.personName('  Mari\u0301a   José  '),
        'María José'
    );
});

test('Rechaza nombres inválidos',()=>{

    for(const x of [
        null,
        '',
        '   ',
        'Astr1d',
        '123',
        '<script>',
        'Ana_',
        'Ana\nMaria',
        'A'.repeat(101),
        '---',
        'A 3',
        'A😀'
    ]){
        assert.throws(
            ()=>v.personName(x),
            {status:400}
        );
    }
});

test('Valida correos electrónicos',()=>{

    assert.equal(
        v.email('  A.B+test@Ejemplo.mx  '),
        'a.b+test@ejemplo.mx'
    );

    for(const x of [
        '',
        'a@',
        'a@b',
        'a..b@example.com',
        'a@-example.com',
        'a@example..com',
        'a@b.c@d.com',
        'a b@c.com',
        'a'.repeat(65)+'@example.com'
    ]){
        assert.throws(
            ()=>v.email(x),
            {status:400}
        );
    }
});

test('Contraseña de mínimo 6 caracteres',()=>{

    for(const x of [
        'Abcde!',
        'Ábcde!',
        'Abcdé#',
        'Abc !d',
        'A!'+'ñ'.repeat(126)
    ]){
        assert.equal(v.password(x),x);
    }

    for(const x of [
        null,
        '',
        '      ',
        'Abcd!',
        'abcde!',
        'ABCDE!',
        'Abcdef',
        'Abcde ',
        'Abcde1',
        'Abcde!\n',
        'A!'+'a'.repeat(127)
    ]){
        assert.throws(
            ()=>v.password(x),
            {status:400}
        );
    }
});

test('Conserva anclajes de componentes',()=>{

    const d=base();

    d.edges=[{
        ...edge('dependency','c','d'),
        sourceAnchor:{x:1,y:.3},
        targetAnchor:{x:.6,y:0}
    }];

    assert.deepEqual(v.diagram(d).edges,d.edges);

    delete d.edges[0].sourceAnchor;

    assert.equal(
        v.diagram(d).edges[0].sourceAnchor,
        undefined
    );
});

test('Rechaza anclajes inválidos',()=>{

    const d=base();

    d.edges=[{
        ...edge('dependency','c','d'),
        sourceAnchor:{x:.5,y:.5}
    }];

    assert.throws(()=>v.diagram(d),/borde/);

    d.edges[0].sourceAnchor={x:1,y:2};

    assert.throws(()=>v.diagram(d));

    const a=base();

    a.edges[0].sourceAnchor={x:1,y:0};

    assert.throws(()=>v.diagram(a),/Anclaje/);
});

// Pruebas de diagramas de casos de uso.

const usecases=()=>({

    version:1,

    tipo:'casos_uso',

    nodes:[

        {
            ...n('actor','actor'),
            x:0,y:0,w:80,h:110,
            label:'Cliente'
        },

        {
            ...n('a','usecase'),
            x:150,y:60,w:160,h:76,
            label:'Comprar'
        },

        {
            ...n('b','usecase'),
            x:150,y:160,w:160,h:76,
            label:'Pagar'
        },

        {
            ...n('s','system'),
            x:100,y:0,w:300,h:300,
            label:'Tienda'
        }
    ],

    edges:[]
});

test('CU: conserva tipo y relaciones válidas',()=>{

    const d=usecases();

    d.edges=[
        edge('association','actor','a','x'),
        edge('include','a','b','y'),
        edge('extend','b','a','z')
    ];

    assert.equal(v.diagram(d).tipo,'casos_uso');

    assert.equal(
        CU.diagramIssue(d,{complete:true}),
        null
    );
});

test('CU: rechaza elementos y relaciones incompatibles',()=>{

    const d=usecases();

    d.nodes[0].type='component';

    assert.throws(()=>v.diagram(d));

    d.nodes[0].type='actor';

    d.edges=[edge('include','actor','a')];

    assert.throws(()=>v.diagram(d));

    d.edges=[edge('association','a','b')];

    assert.throws(()=>v.diagram(d));
});

test('CU: generalización y ciclos',()=>{

    const d=usecases();

    d.edges=[
        edge('generalization','a','b','x')
    ];

    assert.equal(v.diagram(d).edges.length,1);

    d.edges.push(
        edge('generalization','b','a','y')
    );

    assert.throws(()=>v.diagram(d),/ciclos/);

    d.edges=[
        edge('include','a','b','x'),
        edge('include','b','a','y')
    ];

    assert.throws(()=>v.diagram(d),/ciclos/);
});

test('CU: rechaza duplicados y autorrelaciones',()=>{

    const d=usecases();

    d.edges=[
        edge('association','actor','a','x'),
        edge('association','a','actor','y')
    ];

    assert.throws(()=>v.diagram(d),/ya existe/);

    d.edges=[edge('include','a','a')];

    assert.throws(()=>v.diagram(d));
});

test('CU: valida límites del sistema al exportar',()=>{

    const d=usecases();

    d.nodes[0].x=200;

    assert.equal(v.diagram(d).nodes.length,4);

    assert.match(
        CU.diagramIssue(d,{complete:true}),
        /fuera/
    );

    d.nodes[0].x=0;

    d.nodes[1].x=20;

    assert.match(
        CU.diagramIssue(d,{complete:true}),
        /dentro/
    );

    d.nodes.push({
        ...d.nodes[3],
        id:'s2'
    });

    assert.throws(
        ()=>v.diagram(d),
        /un límite/
    );
});

test('CU: valida anclajes elípticos y tipo',()=>{

    const d=usecases();

    d.edges=[{

        ...edge('include','a','b'),

        sourceAnchor:{x:1,y:.5},

        targetAnchor:{x:.5,y:0}
    }];

    assert.deepEqual(v.diagram(d).edges,d.edges);

    d.edges[0].targetAnchor={x:0,y:0};

    assert.throws(()=>v.diagram(d),/borde/);

    assert.throws(()=>v.diagram({
        ...d,
        tipo:'otro'
    }));
});