'use strict';

const types=[
    'component',
    'provided',
    'required',
    'port',
    'note'
];

const UML=require('../public/js/uml-rules');
const CU=require('../public/js/usecase-rules');

const colors=[
    '#ffffff',
    '#e0edff',
    '#dcfce7',
    '#fef3c7',
    '#f3e8ff',
    '#ffe4e6'
];

const fail=message=>{

    const e=new Error(message);

    e.status=400;

    throw e;
};

function diagramType(v='componentes'){

    if(!['componentes','casos_uso'].includes(v)){
        fail('Tipo de diagrama inválido.');
    }

    return v;
}

function string(value,max,label){

    if(
        typeof value!=='string'||
        !value.trim()||
        [...value.trim()].length>max||
        /[\u0000-\u001f\u007f]/.test(value)
    ){
        fail(
            `${label}: valor obligatorio de hasta ${max} caracteres.`
        );
    }

    return value.trim();
}

const {
    personName,
    email,
    password
}=require('../public/js/account-rules');

function id(v){

    if(
        !/^[1-9]\d{0,9}$/.test(String(v))||
        Number(v)>4294967295
    ){
        fail('Identificador inválido.');
    }

    return Number(v);
}

function key(v){

    if(
        typeof v!=='string'||
        !/^[a-zA-Z0-9_-]{1,64}$/.test(v)
    ){
        fail('Identificador de elemento inválido.');
    }

    return v;
}

function num(v,min,max){

    if(
        typeof v!=='number'||
        !Number.isFinite(v)||
        v<min||
        v>max
    ){
        fail('Coordenada o dimensión inválida.');
    }

    return v;
}

function label(v,max=200){

    if(
        typeof v!=='string'||
        [...v].length>max||
        /[\u0000-\u0008\u000b-\u001f\u007f]/.test(v)
    ){
        fail('Texto inválido.');
    }

    return v;
}

// Validación de anclajes de relaciones.

function anchor(value,node){

    if(
        !value||
        typeof value!=='object'||
        Array.isArray(value)||
        ![
            'component',
            'note',
            'actor',
            'usecase',
            'system'
        ].includes(node.type)
    ){
        fail('Anclaje de relación inválido.');
    }

    const x=num(value.x,0,1);
    const y=num(value.y,0,1);

    if(node.type==='usecase'){

        if(
            Math.abs(
                (2*x-1)**2+(2*y-1)**2-1
            )>0.00001
        ){
            fail(
                'El anclaje debe estar en el borde del caso de uso.'
            );
        }

    }else if(
        x!==0&&x!==1&&y!==0&&y!==1
    ){

        fail(
            'El anclaje debe estar en el borde del elemento.'
        );
    }

    return {x,y};
}

// Validación de diagramas.

function diagram(v){

    if(
        !v||
        typeof v!=='object'||
        Array.isArray(v)||
        v.version!==1||
        !Array.isArray(v.nodes)||
        !Array.isArray(v.edges)||
        v.nodes.length>400||
        v.edges.length>800
    ){
        fail(
            'Formato de diagrama inválido o demasiado grande.'
        );
    }

    const tipo=diagramType(v.tipo);

    const rules=tipo==='casos_uso'
        ?CU
        :UML;

    const allowed=tipo==='casos_uso'
        ?CU.nodes
        :types;

    const ids=new Set();

    const nodes=v.nodes.map(n=>{

        if(!n||!allowed.includes(n.type)){
            fail('Tipo de elemento no admitido.');
        }

        const k=key(n.id);

        if(ids.has(k)){
            fail('Elementos duplicados.');
        }

        ids.add(k);

        return {
            id:k,
            type:n.type,
            x:num(n.x,-10000,10000),
            y:num(n.y,-10000,10000),
            w:num(n.w,10,1600),
            h:num(n.h,10,1600),
            label:label(n.label),
            color:colors.includes(n.color)
                ?n.color
                :'#ffffff',

            parent:n.parent==null
                ?null
                :key(n.parent)
        };
    });

    const byId=new Map(
        nodes.map(n=>[n.id,n])
    );

    for(const n of nodes){

        if(
            n.parent!==null&&(
                !['port','provided','required'].includes(n.type)||
                byId.get(n.parent)?.type!=='component'
            )
        ){
            fail(
                'El elemento debe estar asociado a un componente.'
            );
        }
    }

    const edgeIds=new Set();

    const edges=v.edges.map(e=>{

        if(!e||!rules.types.includes(e.type)){
            fail('Relación no admitida.');
        }

        const k=key(e.id);

        if(edgeIds.has(k)||ids.has(k)){
            fail('Relaciones duplicadas.');
        }

        edgeIds.add(k);

        const source=key(e.source);
        const target=key(e.target);

        if(
            !ids.has(source)||
            !ids.has(target)||
            source===target
        ){
            fail('Extremos de relación inválidos.');
        }

        const out={
            id:k,
            type:e.type,
            source,
            target,
            label:label(e.label,150)
        };

        if(e.sourceAnchor!==undefined){

            out.sourceAnchor=anchor(
                e.sourceAnchor,
                byId.get(source)
            );
        }

        if(e.targetAnchor!==undefined){

            out.targetAnchor=anchor(
                e.targetAnchor,
                byId.get(target)
            );
        }

        return out;
    });

    const issue=rules.diagramIssue({
        nodes,
        edges
    });

    if(issue)fail(issue);

    return {
        version:1,
        ...(v.tipo===undefined?{}:{tipo}),
        nodes,
        edges
    };
}

module.exports={
    string,
    personName,
    email,
    password,
    id,
    diagram,
    diagramType,
    fail
};