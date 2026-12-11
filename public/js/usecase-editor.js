'use strict';

(() => {

    const originalApi=App.api;

    App.api=async function(url,opts={}){

        const result=await originalApi(url,opts);

        if(
            (opts.method||'GET')==='GET'&&
            /^\/api\/diagrams\/\d+$/.test(url)&&
            result.contenido_json?.tipo==='casos_uso'
        ){
            install();
        }

        return result;
    };

    let installed=false;

    function install(){

        if(installed)return;

        installed=true;

        const CU=window.UseCaseRules;

        Object.assign(UML,CU);

        Object.assign(nodeNames,{
            actor:'Actor',
            usecase:'Caso de uso',
            system:'Límite del sistema'
        });

        Object.assign(edgeNames,{
            include:'Inclusión',
            extend:'Extensión',
            generalization:'Generalización'
        });

        Object.assign(definitions,{
            actor:[80,110,'Actor'],
            usecase:[160,76,'Caso de uso'],
            system:[500,350,'Sistema']
        });

        for(const b of document.querySelectorAll('[data-kind]')){

            b.classList.toggle(
                'hidden',
                b.dataset.kind!=='casos_uso'
            );
        }

        document.querySelector('.toolbar-label')
            .textContent='UML · CASOS DE USO';

        const baseDraw=draw;
        const baseNode=drawNode;
        const baseProps=props;
        const baseAdd=addNode;
        const basePoint=edgePoint;
        const baseBorder=borderAnchor;

        // Representación gráfica de los elementos.

        drawNode=function(n,parent){

            if(n.type==='note')
                return baseNode(n,parent);

            const g=el('g',{
                'data-id':n.id,
                class:'svg-node',
                transform:`translate(${n.x} ${n.y})`
            },parent);

            const {w,h}=n;
            const stroke='#43556e';

            const attrs={
                stroke,
                'stroke-width':1.5,
                fill:n.color
            };

            // Caso de uso.

            if(n.type==='usecase'){

                el('ellipse',{
                    cx:w/2,
                    cy:h/2,
                    rx:w/2,
                    ry:h/2,
                    ...attrs
                },g);

                const limit=Math.max(
                    3,Math.floor(w*.70/7)
                );

                const max=Math.max(
                    1,Math.floor((h*.65)/15)
                );

                const count=Math.min(
                    max,lines(n.label,limit).length
                );

                multiline(
                    g,
                    n.label,
                    w/2,
                    h/2+4-(count-1)*7.5,
                    limit,
                    max,
                    {'text-anchor':'middle'}
                );

            // Actor.

            }else if(n.type==='actor'){

                const x=w/2;
                const body=Math.max(12,h-24);

                const r=Math.min(
                    w*.15,body*.15,15
                );

                const headY=body*.15;
                const neck=headY+r;
                const hip=body*.66;
                const shoulder=body*.42;

                el('rect',{
                    width:w,
                    height:h,
                    fill:'transparent'
                },g);

                el('circle',{
                    cx:x,
                    cy:headY,
                    r,
                    ...attrs
                },g);

                el('path',{
                    d:`M${x} ${neck} V${hip}
                       M${w*.20} ${shoulder} H${w*.80}
                       M${x} ${hip} L${w*.23} ${body*.93}
                       M${x} ${hip} L${w*.77} ${body*.93}`,
                    stroke,
                    'stroke-width':1.7,
                    fill:'none'
                },g);

                multiline(
                    g,
                    n.label,
                    w/2,
                    h-5,
                    Math.max(3,Math.floor(w/7)),
                    1,
                    {'text-anchor':'middle'}
                );

            // Límite del sistema.

            }else if(n.type==='system'){

                el('rect',{
                    width:w,
                    height:h,
                    fill:'none',
                    stroke,
                    'stroke-width':12,
                    'stroke-opacity':0,
                    'pointer-events':'stroke'
                },g);

                el('rect',{
                    width:w,
                    height:h,
                    fill:'none',
                    stroke,
                    'stroke-width':1.5,
                    'pointer-events':'stroke'
                },g);

                txt(g,w/2,19,n.label,{
                    'text-anchor':'middle',
                    'font-weight':600
                });
            }

            return g;
        };

        // Anclajes de las relaciones sobre las elipses.

        function ellipseAnchor(n,p){

            const c=center(n);

            const x=(p.x-c.x)/(n.w/2);
            const y=(p.y-c.y)/(n.h/2);

            const d=Math.hypot(x,y);

            return d
                ?{
                    x:clamp(.5+x/(2*d),0,1),
                    y:clamp(.5+y/(2*d),0,1)
                }
                :{x:1,y:.5};
        }

        borderAnchor=function(n,p){

            return n.type==='usecase'
                ?ellipseAnchor(n,p)
                :baseBorder(n,p);
        };

        edgePoint=function(n,p){

            if(n.type!=='usecase')
                return basePoint(n,p);

            const a=ellipseAnchor(n,p);

            return {
                x:n.x+n.w*a.x,
                y:n.y+n.h*a.y
            };
        };

        // Geometría y separación de relaciones paralelas.

        edgeGeometry=function(e,a,b){

            const p=edgeAnchor(
                a,e.sourceAnchor,center(b)
            );

            const q=edgeAnchor(
                b,e.targetAnchor,center(a)
            );

            const parallels=data.edges.filter(x=>
                (x.source===a.id&&x.target===b.id)||
                (x.source===b.id&&x.target===a.id)
            );

            const i=parallels.findIndex(
                x=>x.id===e.id
            );

            const offset=26*
                (i-(parallels.length-1)/2)*
                (a.id>b.id?-1:1);

            const vx=q.x-p.x;
            const vy=q.y-p.y;

            const l=Math.hypot(vx,vy)||1;

            const c={
                x:(p.x+q.x)/2-vy/l*offset*2,
                y:(p.y+q.y)/2+vx/l*offset*2
            };

            return {
                p,q,c,

                d:offset
                    ?`M${p.x} ${p.y} Q${c.x} ${c.y} ${q.x} ${q.y}`
                    :`M${p.x} ${p.y} L${q.x} ${q.y}`,

                label:{
                    x:(p.x+2*c.x+q.x)/4,
                    y:(p.y+2*c.y+q.y)/4-8
                }
            };
        };

        // Dibujar relaciones UML de casos de uso.

        drawEdge=function(e,parent){

            const a=byId(e.source);
            const b=byId(e.target);

            if(!a||!b)return;

            const {q,c,d,label}=edgeGeometry(e,a,b);

            const g=el('g',{
                'data-id':e.id,
                class:'svg-edge'
            },parent);

            const stroke='#43556e';

            el('path',{
                d,
                stroke:'transparent',
                'stroke-width':14,
                fill:'none'
            },g);

            el('path',{
                d,
                stroke,
                'stroke-width':1.6,
                fill:'none',

                ...(
                    ['include','extend','annotation'].includes(e.type)
                        ?{'stroke-dasharray':'7 5'}
                        :{}
                )
            },g);

            if(
                ['include','extend','generalization']
                    .includes(e.type)
            ){

                const dx=q.x-c.x;
                const dy=q.y-c.y;

                const l=Math.hypot(dx,dy)||1;

                const ux=dx/l;
                const uy=dy/l;

                const triangle=e.type==='generalization';

                const length=triangle?14:11;
                const w=triangle?7:5;

                const bx=q.x-ux*length;
                const by=q.y-uy*length;

                el('path',{
                    d:`M${bx-uy*w} ${by+ux*w}
                       L${q.x} ${q.y}
                       L${bx+uy*w} ${by-ux*w}
                       ${triangle?' Z':''}`,

                    stroke,
                    'stroke-width':1.5,
                    fill:triangle?'#fff':'none'
                },g);
            }

            // Las etiquetas include y extend son obligatorias.

            const stereotype=
                ['include','extend'].includes(e.type)
                    ?'«'+e.type+'»'
                    :'';

            const attrs={
                'text-anchor':'middle',
                'font-size':11,
                stroke:'#fff',
                'stroke-width':3,
                'paint-order':'stroke',
                fill:'#40516a'
            };

            if(stereotype)
                txt(g,label.x,label.y,stereotype,attrs);

            if(e.label)
                txt(
                    g,
                    label.x,
                    label.y+(stereotype?14:0),
                    e.label,
                    attrs
                );

            return g;
        };

        // Mantener el límite detrás de los demás elementos.

        draw=function(){

            baseDraw();

            for(const n of data.nodes.filter(
                n=>n.type==='system'
            )){

                const group=[...scene.children].find(
                    g=>g.dataset.id===n.id
                );

                if(group)scene.prepend(group);
            }

            const n=selected();

            if(
                n&&
                byId(n.id)&&
                ['actor','usecase','system'].includes(n.type)&&
                tool.kind==='select'
            ){
                drawResizeHandles(n);
            }
        };

        // Panel de propiedades.

        props=function(){

            baseProps();

            const n=selected();

            if(
                n&&
                byId(n.id)&&
                ['actor','usecase','system'].includes(n.type)
            ){

                $('size-fields').classList.remove('hidden');

                $('color-field').classList.toggle(
                    'hidden',n.type==='system'
                );
            }
        };

        // Creación de elementos.

        addNode=function(type,p){

            if(!CU.nodes.includes(type))return;

            if(
                type==='system'&&
                data.nodes.some(n=>n.type==='system')
            ){
                return notify(
                    'Solo se admite un límite del sistema.'
                );
            }

            baseAdd(type,p);
        };

        // Reconexión de los extremos de las flechas.

        reconnect=function(d,p){

            const e=data.edges.find(
                x=>x.id===d.id
            );

            if(!e)return;

            const t=12/view.z;

            const hits=[...data.nodes]
                .reverse()
                .filter(n=>{

                    if(n.type==='system'){

                        const a=baseBorder(n,p);

                        return Math.hypot(
                            n.x+n.w*a.x-p.x,
                            n.y+n.h*a.y-p.y
                        )<=t;
                    }

                    return p.x>=n.x-t&&
                        p.x<=n.x+n.w+t&&
                        p.y>=n.y-t&&
                        p.y<=n.y+n.h+t;
                })
                .sort((a,b)=>
                    Number(a.type==='system')-
                    Number(b.type==='system')
                );

            let error=
                'Suelta el extremo sobre un elemento compatible.';

            for(const n of hits){

                const key=d.end+'Anchor';

                const candidate={
                    ...e,
                    [d.end]:n.id,
                    [key]:borderAnchor(n,p)
                };

                const issue=CU.edgeIssue(
                    candidate,
                    data.nodes,
                    data.edges
                );

                if(issue){

                    error=issue;

                    continue;
                }

                change(()=>Object.assign(e,candidate));

                return notify(
                    'Extremo de la relación actualizado.',
                    true
                );
            }

            notify(error);
        };

        // Mover el límite junto con sus casos de uso.

        svg.addEventListener('pointerdown',()=>{

            if(drag?.kind!=='node')return;

            const n=byId(drag.id);

            if(n?.type==='system'){

                drag.children=data.nodes
                    .filter(c=>
                        c.type==='usecase'&&CU.inside(c,n)
                    )
                    .map(c=>({
                        id:c.id,
                        x:c.x,
                        y:c.y
                    }));
            }
        });
    }

})();