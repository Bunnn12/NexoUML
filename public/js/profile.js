'use strict';

const {api,session,$,message,busy}=App;

let user;
let diagrams=[];

const fmt=v=>v
    ?new Intl.DateTimeFormat('es-MX',{
        dateStyle:'medium',
        timeStyle:'short'
    }).format(new Date(v.replace?.(' ','T')||v))
    :'—';

function openDiagram(id){

    location.href='/editor.html?id='+encodeURIComponent(id);
}

function render(){

    const list=$('diagram-list');

    list.replaceChildren();

    const q=$('search').value.trim().toLocaleLowerCase();

    const filtered=diagrams.filter(d=>
        d.nombre.toLocaleLowerCase().includes(q)
    );

    $('count').textContent=diagrams.length;

    $('empty').classList.toggle(
        'hidden',filtered.length>0
    );

    $('empty-title').textContent=q
        ?'No hay resultados'
        :'Todavía no hay diagramas';

    $('empty-text').textContent=q
        ?'Prueba con otro nombre.'
        :'Crea tu primer diagrama para comenzar.';

    $('empty-new').classList.toggle('hidden',!!q);

    for(const d of filtered){

        const card=document.createElement('article');

        card.className='diagram-card';

        const thumb=document.createElement('button');

        thumb.className='diagram-thumb';
        thumb.type='button';

        thumb.setAttribute(
            'aria-label','Abrir '+d.nombre
        );

        // Vista previa según el tipo de diagrama.

        if(d.tipo==='casos_uso'){

            thumb.innerHTML=`
                <svg viewBox="0 0 220 95" aria-hidden="true">
                    <g stroke="#7c9bc8"
                       stroke-width="1.5"
                       fill="none">

                        <circle cx="36" cy="24" r="7"/>

                        <path d="M36 31V53
                                 M22 40H50
                                 M36 53L25 68
                                 M36 53L47 68
                                 M50 40L85 45"/>

                        <rect x="76" y="10"
                              width="128" height="75"/>

                        <ellipse cx="140" cy="45"
                                 rx="55" ry="17"
                                 fill="#fff"/>

                    </g>
                </svg>
            `;

        }else{

            thumb.innerHTML=`
                <svg viewBox="0 0 220 95" aria-hidden="true">
                    <g fill="#fff"
                       stroke="#7c9bc8"
                       stroke-width="1.4">

                        <rect x="22" y="25"
                              width="65" height="44" rx="3"/>

                        <rect x="133" y="25"
                              width="65" height="44" rx="3"/>

                        <path d="M87 47H133"
                              stroke-dasharray="4 3"/>

                        <path d="M125 42l8 5-8 5"
                              fill="none"/>

                        <rect x="72" y="30"
                              width="9" height="12"/>

                        <rect x="183" y="30"
                              width="9" height="12"/>

                    </g>
                </svg>
            `;
        }

        thumb.onclick=()=>openDiagram(d.id);

        const info=document.createElement('div');

        info.className='diagram-info';

        const h=document.createElement('button');

        h.className='diagram-title';

        h.textContent=d.nombre;

        h.onclick=()=>openDiagram(d.id);

        const type=document.createElement('p');

        type.className='hint';

        type.textContent=d.tipo==='casos_uso'
            ?'Casos de uso'
            :'Componentes';

        const date=document.createElement('p');

        date.className='hint';

        try{

            date.textContent=
                'Modificado: '+fmt(d.fecha_modificacion);

        }catch{

            date.textContent='Fecha no disponible';
        }

        const actions=document.createElement('div');

        actions.className='diagram-actions';

        const edit=document.createElement('button');

        edit.className='secondary';
        edit.textContent='Abrir';

        edit.onclick=()=>openDiagram(d.id);

        const del=document.createElement('button');

        del.className='link-button danger-text';

        del.textContent='Eliminar';

        del.onclick=async()=>{

            if(!confirm(
                '¿Eliminar el diagrama «'+d.nombre+'»?'
            ))return;

            try{

                await api('/api/diagrams/'+d.id,{
                    method:'DELETE'
                });

                await load();

                message(
                    $('profile-message'),
                    'Diagrama eliminado.',
                    true
                );

            }catch(e){

                message(
                    $('profile-message'),
                    e.message
                );
            }
        };

        actions.append(edit,del);

        info.append(h,type,date,actions);

        card.append(thumb,info);

        list.append(card);
    }
}

async function load(){

    diagrams=await api('/api/diagrams');

    render();
}

function newDialog(){

    if(!user)return;

    $('new-form').reset();

    message($('new-error'));

    $('new-dialog').showModal();

    $('diagram-name').focus();
}

$('new-diagram').onclick=newDialog;
$('empty-new').onclick=newDialog;
$('search').oninput=render;

for(const b of document.querySelectorAll('[data-close]')){

    b.onclick=()=>$(b.dataset.close).close();
}

// Crear diagrama.

$('new-form').onsubmit=e=>{

    e.preventDefault();

    busy($('create-submit'),async()=>{

        try{

            const d=await api('/api/diagrams',{

                method:'POST',

                body:{
                    nombre:$('diagram-name').value,
                    tipo:$('diagram-type').value
                }
            });

            openDiagram(d.id);

        }catch(e){

            message(
                $('new-error'),
                e.message
            );
        }
    });
};

// Cerrar sesión.

$('logout').onclick=()=>busy(
    $('logout'),
    async()=>{

        try{

            await api('/api/logout',{
                method:'POST'
            });

            location.replace('/');

        }catch(e){

            message(
                $('profile-message'),
                e.message
            );
        }
    }
);

// Perfil del usuario.

$('account-btn').onclick=()=>{

    if(!user)return;

    $('account-info').textContent=
        user.nombre+' '+user.apellido+' · '+user.correo;

    $('delete-account-form').reset();

    message($('account-error'));

    $('account-dialog').showModal();
};

// Eliminación lógica de cuenta.

$('delete-account-form').onsubmit=e=>{

    e.preventDefault();

    if(!confirm(
        '¿Eliminar tu cuenta? Perderás el acceso a tus diagramas. Si vuelves a registrarte con el mismo correo, comenzarás desde cero.'
    ))return;

    busy(e.submitter,async()=>{

        try{

            await api('/api/account',{

                method:'DELETE',

                body:{
                    password:$('delete-password').value
                }
            });

            location.replace('/');

        }catch(e){

            message(
                $('account-error'),
                e.message
            );
        }
    });
};

// Inicialización.

(async()=>{

    try{

        user=await session(true);

        if(!user)return;

        $('user-name').textContent=
            user.nombre+' '+user.apellido;

        await load();

    }catch(e){

        message(
            $('profile-message'),
            e.message
        );
    }

})();