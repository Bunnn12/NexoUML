'use strict';

(function(root,factory){

    const rules=factory();

    if(typeof module==='object'&&module.exports)
        module.exports=rules;
    else
        root.UseCaseRules=rules;

})(globalThis,()=>{

    const nodes=['actor','usecase','system','note'];

    const types=[
        'association',
        'include',
        'extend',
        'generalization',
        'annotation'
    ];

    const isInterface=()=>false;
    const attachable=()=>false;

    const parentIssue=(n,p)=>p
        ?'Los elementos de CU no usan componentes asociados.'
        :null;

    function edgeIssue(e,ns,edges=[]){

        const map=new Map(ns.map(n=>[n.id,n]));

        const a=map.get(e.source);
        const b=map.get(e.target);

        if(!a||!b||a.id===b.id)
            return 'Selecciona dos elementos distintos.';

        if(!types.includes(e.type))
            return 'Relación no admitida en casos de uso.';

        const pair=[a.type,b.type];

        if(
            e.type==='association'&&
            !(pair.includes('actor')&&pair.includes('usecase'))
        ){
            return 'La asociación conecta un actor y un caso de uso.';
        }

        if(
            ['include','extend'].includes(e.type)&&
            pair.some(t=>t!=='usecase')
        ){
            return 'Include y extend conectan dos casos de uso.';
        }

        if(
            e.type==='generalization'&&
            !(a.type===b.type&&['actor','usecase'].includes(a.type))
        ){
            return 'La generalización conecta dos actores o dos casos de uso.';
        }

        if(
            e.type==='annotation'&&
            pair.filter(t=>t==='note').length!==1
        ){
            return 'La anotación conecta una nota con otro elemento UML.';
        }

        const others=edges.filter(x=>x.id!==e.id);

        const symmetric=[
            'association',
            'annotation'
        ].includes(e.type);

        if(others.some(x=>
            x.type===e.type&&(
                (x.source===a.id&&x.target===b.id)||
                (symmetric&&x.source===b.id&&x.target===a.id)
            )
        )){
            return 'Esa relación ya existe.';
        }

        if(['generalization','include'].includes(e.type)){

            const pending=[b.id];
            const seen=new Set();

            while(pending.length){

                const k=pending.pop();

                if(k===a.id)
                    return 'No se permiten ciclos en '+e.type+'.';

                if(seen.has(k))continue;

                seen.add(k);

                for(const x of others){

                    if(x.type===e.type&&x.source===k)
                        pending.push(x.target);
                }
            }
        }

        return null;
    }

    function inside(n,s){

        return n.x>=s.x&&
            n.y>=s.y&&
            n.x+n.w<=s.x+s.w&&
            n.y+n.h<=s.y+s.h;
    }

    function overlaps(n,s){

        return n.x<s.x+s.w&&
            n.x+n.w>s.x&&
            n.y<s.y+s.h&&
            n.y+n.h>s.y;
    }

    function diagramIssue(d,{complete=false}={}){

        if(d.nodes.some(n=>
            !nodes.includes(n.type)||n.parent!=null
        )){
            return 'Elemento no admitido en casos de uso.';
        }

        const systems=d.nodes.filter(n=>n.type==='system');

        if(systems.length>1)
            return 'Este editor admite un límite de sistema por diagrama.';

        for(const e of d.edges){

            const issue=edgeIssue(e,d.nodes,d.edges);

            if(issue)return issue;
        }

        if(complete){

            if(d.nodes.some(n=>
                n.type!=='note'&&!n.label.trim()
            )){
                return 'Asigna un nombre a cada actor, caso de uso y sistema.';
            }

            if(systems.length){

                const s=systems[0];

                if(d.nodes.some(n=>
                    n.type==='usecase'&&!inside(n,s)
                )){
                    return 'Coloca los casos de uso dentro del límite del sistema.';
                }

                if(d.nodes.some(n=>
                    n.type==='actor'&&overlaps(n,s)
                )){
                    return 'Coloca los actores fuera del límite del sistema.';
                }
            }
        }

        return null;
    }

    return {
        nodes,
        types,
        isInterface,
        attachable,
        parentIssue,
        edgeIssue,
        diagramIssue,
        inside
    };

});