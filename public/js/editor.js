'use strict';

const {api,session,$,busy}=App;
const UML=window.UMLRules;
const svg=$('canvas'),scene=$('scene'),overlay=$('overlay');
const NS='http://www.w3.org/2000/svg';

const nodeNames={
    component:'Componente',
    provided:'Interfaz provista',
    required:'Interfaz requerida',
    port:'Puerto',
    note:'Nota'
};

const edgeNames={
    dependency:'Dependencia',
    assembly:'Ensamblaje',
    delegation:'Delegación',
    realization:'Realización',
    association:'Asociación',
    annotation:'Anotación'
};

const definitions={
    component:[160,90,'Componente'],
    provided:[28,28,''],
    required:[28,28,''],
    port:[14,14,''],
    note:[160,85,'Nota']
};

const id=new URLSearchParams(location.search).get('id');

let data={version:1,nodes:[],edges:[]},
    selection=null,
    tool={kind:'select'},
    origin=null,
    drag=null,
    loaded=false,
    saving=false,
    saved='',
    history=[],
    future=[],
    view={x:0,y:0,z:1};

const uid=()=>globalThis.crypto?.randomUUID?.()||
    'e'+Date.now().toString(36)+Math.random().toString(36).slice(2);

const snapshot=()=>JSON.stringify(data);

const fingerprint=()=>JSON.stringify([
    $('title-input').value,data
]);

const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

const byId=k=>data.nodes.find(n=>n.id===k);

const selected=()=>selection&&(
    byId(selection)||data.edges.find(e=>e.id===selection)
);

function el(tag,attrs={},parent){
    const e=document.createElementNS(NS,tag);

    for(const [k,v] of Object.entries(attrs)){
        e.setAttribute(k,String(v));
    }

    if(parent)parent.append(e);

    return e;
}

function txt(parent,x,y,text,attrs={}){
    const t=el('text',{
        x,y,
        fill:'#26364d',
        'font-family':'Arial, sans-serif',
        'font-size':12,
        ...attrs
    },parent);

    t.textContent=text;

    return t;
}

function lines(s,limit){
    const out=[];

    for(const paragraph of s.split('\n')){
        let rest=paragraph;

        while(rest.length>limit){
            let cut=rest.lastIndexOf(' ',limit);

            if(cut<1)cut=limit;

            out.push(rest.slice(0,cut));
            rest=rest.slice(cut).trimStart();
        }

        out.push(rest);
    }

    return out;
}

function multiline(parent,n,x,y,limit,max,attrs={}){
    const all=lines(n,limit);
    const shown=all.slice(0,max);

    if(all.length>max){
        shown[max-1]=shown[max-1].slice(
            0,Math.max(1,limit-1)
        )+'…';
    }

    shown.forEach((s,i)=>{
        txt(parent,x,y+i*15,s,attrs);
    });
}

function center(n){
    return {
        x:n.x+n.w/2,
        y:n.y+n.h/2
    };
}

function nearestComponent(x,y){
    return [...data.nodes].reverse().find(n=>
        n.type==='component'&&
        x>=n.x-20&&
        x<=n.x+n.w+20&&
        y>=n.y-20&&
        y<=n.y+n.h+20
    );
}

function snapTo(n,p,x,y){
    const distances=[
        Math.abs(x-p.x),
        Math.abs(x-(p.x+p.w)),
        Math.abs(y-p.y),
        Math.abs(y-(p.y+p.h))
    ];

    const side=distances.indexOf(Math.min(...distances));

    let cx=clamp(x,p.x,p.x+p.w);
    let cy=clamp(y,p.y,p.y+p.h);

    if(side===0)cx=p.x;
    if(side===1)cx=p.x+p.w;
    if(side===2)cy=p.y;
    if(side===3)cy=p.y+p.h;

    if(n.type!=='port'){
        const gap=24;

        if(side===0)cx-=gap;
        if(side===1)cx+=gap;
        if(side===2)cy-=gap;
        if(side===3)cy+=gap;
    }

    n.x=clamp(cx-n.w/2,-10000,10000);
    n.y=clamp(cy-n.h/2,-10000,10000);
}

function interfaceAnchor(n){
    const c=center(n);
    const p=byId(n.parent);

    if(!p){
        return {x:c.x-26,y:c.y};
    }

    return {
        x:clamp(c.x,p.x,p.x+p.w),
        y:clamp(c.y,p.y,p.y+p.h)
    };
}

function attachHandle(n){
    return interfaceAnchor(n);
}

function validAssembly(e){
    return e.type==='assembly'&&
        !UML.edgeIssue(e,data.nodes,data.edges);
}

function edgePoint(n,target){
    const c=center(n);
    const dx=target.x-c.x;
    const dy=target.y-c.y;

    if(!dx&&!dy)return c;

    if(n.type==='provided'||n.type==='required'){
        const d=Math.hypot(dx,dy);

        return {
            x:c.x+dx/d*8,
            y:c.y+dy/d*8
        };
    }

    const scale=1/Math.max(
        Math.abs(dx)/(n.w/2),
        Math.abs(dy)/(n.h/2)
    );

    return {
        x:c.x+dx*scale,
        y:c.y+dy*scale
    };
}

// Dibujar elementos UML.

function drawNode(n,parent){

    const g=el('g',{
        'data-id':n.id,
        class:'svg-node',
        transform:`translate(${n.x} ${n.y})`
    },parent);

    const {w,h}=n;
    const stroke='#43556e';

    if(n.type==='component'){

        el('rect',{
            width:w,
            height:h,
            fill:n.color,
            stroke,
            'stroke-width':1.5
        },g);

        txt(
            g,w/2,Math.min(21,h/3),'«component»',
            {
                'text-anchor':'middle',
                'font-size':11,
                fill:'#52627a'
            }
        );

        const ix=w-25;
        const iy=8;

        el('rect',{
            x:ix,
            y:iy,
            width:17,
            height:21,
            fill:n.color,
            stroke,
            'stroke-width':1.1
        },g);

        for(const offset of [4,12]){
            el('rect',{
                x:ix-5,
                y:iy+offset,
                width:9,
                height:4,
                fill:n.color,
                stroke,
                'stroke-width':1
            },g);
        }

        multiline(
            g,n.label,w/2,
            Math.min(42,h-7),
            Math.max(4,Math.floor((w-14)/7.5)),
            Math.max(1,Math.floor((h-40)/15)+1),
            {
                'text-anchor':'middle',
                'font-size':13,
                'font-weight':600
            }
        );

    }else if(n.type==='note'){

        const f=12;

        el('path',{
            d:`M0 0 H${w-f} L${w} ${f} V${h} H0 Z`,
            fill:n.color,
            stroke,
            'stroke-width':1.3
        },g);

        el('path',{
            d:`M${w-f} 0 V${f} H${w}`,
            fill:'none',
            stroke
        },g);

        multiline(
            g,n.label,10,22,
            Math.max(4,Math.floor((w-20)/7)),
            Math.max(1,Math.floor((h-14)/15)),
            {'font-size':12}
        );

    }else if(n.type==='port'){

        el('rect',{
            width:w,
            height:h,
            fill:n.color,
            stroke,
            'stroke-width':1.5
        },g);

        if(n.label){
            txt(g,w/2,h+15,n.label,{
                'text-anchor':'middle',
                'font-size':11
            });
        }

    }else{

        const cx=w/2;
        const cy=h/2;
        const r=8;
        const p=byId(n.parent);
        const c=center(n);
        const a=interfaceAnchor(n);

        const angle=Math.atan2(
            c.y-a.y,c.x-a.x
        )*180/Math.PI;

        el('path',{
            d:`M${a.x-n.x} ${a.y-n.y} L${cx} ${cy}`,
            fill:'none',
            stroke,
            'stroke-width':1.4,
            'pointer-events':'none'
        },g);

        const assembled=data.edges.some(e=>
            e.type==='assembly'&&
            (e.source===n.id||e.target===n.id)&&
            !UML.edgeIssue(e,data.nodes,data.edges)
        );

        if(!assembled){

            const mark=el('g',{
                transform:`translate(${cx} ${cy}) rotate(${angle})`
            },g);

            if(n.type==='provided'){
                el('circle',{
                    r,
                    fill:'#fff',
                    stroke,
                    'stroke-width':1.6
                },mark);

            }else{

                el('path',{
                    d:`M0 ${-r} A${r} ${r} 0 0 0 0 ${r}`,
                    fill:'none',
                    stroke,
                    'stroke-width':1.8
                },mark);
            }

            if(n.label){

                const top=p&&c.y<p.y;

                txt(g,cx,top?cy-r-6:cy+r+13,n.label,{
                    'text-anchor':'middle',
                    'font-size':11,
                    stroke:'#fff',
                    'stroke-width':2.5,
                    'paint-order':'stroke'
                });
            }
        }

        el('rect',{
            width:w,
            height:h,
            fill:'transparent'
        },g);
    }

    return g;
}

// Posición y geometría de las relaciones.

function edgeAnchor(n,anchor,toward){

    return anchor
        ? {
            x:n.x+n.w*anchor.x,
            y:n.y+n.h*anchor.y
        }
        : edgePoint(n,toward);
}

function borderAnchor(n,p){

    const x=clamp((p.x-n.x)/n.w,0,1);
    const y=clamp((p.y-n.y)/n.h,0,1);

    const options=[
        {x:0,y},
        {x:1,y},
        {x,y:0},
        {x,y:1}
    ];

    return options.reduce((best,a)=>
        Math.hypot(
            n.x+n.w*a.x-p.x,
            n.y+n.h*a.y-p.y
        )<
        Math.hypot(
            n.x+n.w*best.x-p.x,
            n.y+n.h*best.y-p.y
        )?a:best
    );
}

function edgeGeometry(e,a,b){

    const p=edgeAnchor(a,e.sourceAnchor,center(b));
    const q=edgeAnchor(b,e.targetAnchor,center(a));

    let offset=0;

    if(a.type==='component'&&b.type==='component'){

        const samePair=(x,y)=>
            x===a.id&&y===b.id||
            x===b.id&&y===a.id;

        const direct=data.edges.filter(x=>
            samePair(x.source,x.target)
        );

        const assembly=data.edges.some(x=>
            x.type==='assembly'&&samePair(
                byId(x.source)?.parent,
                byId(x.target)?.parent
            )
        );

        if(assembly||direct.length>1){

            const i=direct.findIndex(x=>x.id===e.id);

            offset=assembly
                ?36*(Math.floor(i/2)+1)*(i%2?-1:1)
                :32*(i-(direct.length-1)/2);

            if(a.id>b.id)offset=-offset;
        }
    }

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
}

function drawEdge(e,parent){

    const a=byId(e.source);
    const b=byId(e.target);

    if(!a||!b)return;

    if(validAssembly(e)){
        return drawAssembly(e,a,b,parent);
    }

    const {p,q,c,d,label}=edgeGeometry(e,a,b);

    const dx=q.x-c.x;
    const dy=q.y-c.y;
    const len=Math.hypot(dx,dy)||1;

    const ux=dx/len;
    const uy=dy/len;
    const px=-uy;
    const py=ux;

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
            ['dependency','realization','annotation'].includes(e.type)
            ?{'stroke-dasharray':'7 5'}
            :{}
        )
    },g);

    if(['dependency','realization'].includes(e.type)){

        const l=e.type==='realization'?14:11;
        const w=e.type==='realization'?6:5;

        const arrow=
            `M${q.x-ux*l+px*w} ${q.y-uy*l+py*w}`+
            ` L${q.x} ${q.y}`+
            ` L${q.x-ux*l-px*w} ${q.y-uy*l-py*w}`;

        el('path',{
            d:arrow+(e.type==='realization'?' Z':''),
            fill:e.type==='realization'?'#fff':'none',
            stroke,
            'stroke-width':1.5
        },g);
    }

    if(e.label){
        txt(g,label.x,label.y,e.label,{
            'text-anchor':'middle',
            'font-size':11,
            stroke:'#fff',
            'stroke-width':3,
            'paint-order':'stroke',
            fill:'#40516a'
        });
    }

    return g;
}

function drawAssembly(e,a,b,parent){

    const required=a.type==='required'?a:b;
    const provided=a.type==='provided'?a:b;

    const p=center(required);
    const q=center(provided);

    const m={
        x:(p.x+q.x)/2,
        y:(p.y+q.y)/2
    };

    const angle=Math.atan2(
        q.y-p.y,q.x-p.x
    )*180/Math.PI;

    const len=Math.hypot(q.x-p.x,q.y-p.y)/2;

    const g=el('g',{
        'data-id':e.id,
        class:'svg-edge'
    },parent);

    const stroke='#43556e';

    const mark=el('g',{
        transform:`translate(${m.x} ${m.y}) rotate(${angle})`
    },g);

    if(len>11){
        el('path',{
            d:`M${-len} 0 H-11 M8 0 H${len}`,
            stroke,
            'stroke-width':1.6,
            fill:'none'
        },mark);
    }

    el('path',{
        d:'M0 -11 A11 11 0 0 0 0 11',
        fill:'none',
        stroke,
        'stroke-width':1.7
    },mark);

    el('circle',{
        r:7.5,
        fill:'#fff',
        stroke,
        'stroke-width':1.6
    },mark);

    el('path',{
        d:`M${-len} 0 H${len}`,
        stroke:'transparent',
        'stroke-width':18,
        fill:'none'
    },mark);

    const name=e.label||provided.label||required.label;

    if(name){
        txt(g,m.x,m.y-16,name,{
            'text-anchor':'middle',
            'font-size':11,
            stroke:'#fff',
            'stroke-width':3,
            'paint-order':'stroke'
        });
    }

    return g;
}

// Extremos arrastrables de las relaciones.

function relationPoints(e){

    const a=byId(e.source);
    const b=byId(e.target);

    if(!a||!b)return null;

    if(validAssembly(e)){
        return {
            p:center(a),
            q:center(b)
        };
    }

    return edgeGeometry(e,a,b);
}

function relationHandles(e){

    const points=relationPoints(e);

    if(!points)return;

    for(const [end,p] of [
        ['source',points.p],
        ['target',points.q]
    ]){

        const h=el('circle',{
            cx:p.x,
            cy:p.y,
            r:6/view.z,
            fill:'#fff',
            stroke:'#2563eb',
            'stroke-width':2/view.z,
            'data-edge-handle':e.id,
            'data-end':end,
            class:'attach-handle'
        },overlay);

        el('title',{},h).textContent=
            end==='source'
            ?'Arrastra el origen de la relación'
            :'Arrastra el destino de la relación';
    }
}

function endpointCandidate(p){

    const tolerance=12/view.z;

    return [...data.nodes].reverse().find(n=>
        p.x>=n.x-tolerance&&
        p.x<=n.x+n.w+tolerance&&
        p.y>=n.y-tolerance&&
        p.y<=n.y+n.h+tolerance
    );
}

function reconnect(d,p){

    const e=data.edges.find(x=>x.id===d.id);
    const n=endpointCandidate(p);

    if(!e||!n){
        return notify(
            'Suelta el extremo sobre un elemento UML compatible.'
        );
    }

    const candidate={
        ...e,
        [d.end]:n.id
    };

    const key=d.end+'Anchor';

    if(['component','note'].includes(n.type)){
        candidate[key]=borderAnchor(n,p);
    }else{
        delete candidate[key];
    }

    const issue=UML.edgeIssue(
        candidate,data.nodes,data.edges
    );

    if(issue)return notify(issue);

    change(()=>{

        Object.assign(e,candidate);

        if(!candidate[key]){
            delete e[key];
        }
    });

    notify('Extremo de la relación actualizado.',true);
}

function connectionHandles(){

    for(const n of data.nodes.filter(UML.isInterface)){

        const c=center(n);

        if(data.edges.some(e=>
            validAssembly(e)&&
            (e.source===n.id||e.target===n.id)
        )){

            const h=el('circle',{
                cx:c.x,
                cy:c.y,
                r:4,
                fill:'#fff',
                stroke:'#64748b',
                'stroke-width':1.2,
                'data-id':n.id,
                class:'interface-selector'
            },overlay);

            el('title',{},h).textContent=
                'Seleccionar interfaz';
        }

        if(!n.parent||selection===n.id){

            const a=attachHandle(n);

            const h=el('circle',{
                cx:a.x,
                cy:a.y,
                r:5.5,
                fill:'#fff',
                stroke:'#2563eb',
                'stroke-width':2,
                'data-attach':n.id,
                class:'attach-handle'
            },overlay);

            el('title',{},h).textContent=
                'Arrastra esta punta hasta un componente';
        }
    }
}

// Redimensionamiento directo de componentes y notas.

function drawResizeHandles(n){

    const handles=[
        ['nw',0,0,'nwse-resize'],
        ['n',.5,0,'ns-resize'],
        ['ne',1,0,'nesw-resize'],
        ['w',0,.5,'ew-resize'],
        ['e',1,.5,'ew-resize'],
        ['sw',0,1,'nesw-resize'],
        ['s',.5,1,'ns-resize'],
        ['se',1,1,'nwse-resize']
    ];

    const size=8/view.z;

    for(const [direction,rx,ry,cursor] of handles){

        el('rect',{
            x:n.x+n.w*rx-size/2,
            y:n.y+n.h*ry-size/2,
            width:size,
            height:size,
            fill:'#fff',
            stroke:'#2563eb',
            'stroke-width':1.5/view.z,
            'data-resize':n.id,
            'data-direction':direction,
            style:`cursor:${cursor}`,
            'pointer-events':'all'
        },overlay);
    }
}

function startResize(n,direction,p){

    return {
        kind:'resize',
        id:n.id,
        direction,
        start:p,
        x:n.x,
        y:n.y,
        w:n.w,
        h:n.h,
        before:snapshot(),

        children:data.nodes
            .filter(c=>c.parent===n.id)
            .map(c=>{

                const pos=center(c);

                const ax=clamp(
                    pos.x,n.x,n.x+n.w
                );

                const ay=clamp(
                    pos.y,n.y,n.y+n.h
                );

                return {
                    id:c.id,
                    rx:(ax-n.x)/n.w,
                    ry:(ay-n.y)/n.h,
                    dx:pos.x-ax,
                    dy:pos.y-ay
                };
            })
    };
}

function resizeNode(d,p){

    const n=byId(d.id);

    if(!n)return;

    const dx=p.x-d.start.x;
    const dy=p.y-d.start.y;

    const direction=d.direction;

    const next={
        x:d.x,
        y:d.y,
        w:d.w,
        h:d.h
    };

    if(direction.includes('e')){
        next.w=clamp(d.w+dx,40,1600);
    }

    if(direction.includes('s')){
        next.h=clamp(d.h+dy,30,1600);
    }

    if(direction.includes('w')){

        const right=d.x+d.w;

        next.w=clamp(
            d.w-dx,
            40,
            Math.min(1600,right+10000)
        );

        next.x=right-next.w;
    }

    if(direction.includes('n')){

        const bottom=d.y+d.h;

        next.h=clamp(
            d.h-dy,
            30,
            Math.min(1600,bottom+10000)
        );

        next.y=bottom-next.h;
    }

    const children=d.children.map(c=>{

        const element=byId(c.id);

        if(!element)return null;

        return {
            element,
            x:next.x+next.w*c.rx+c.dx-element.w/2,
            y:next.y+next.h*c.ry+c.dy-element.h/2
        };

    }).filter(Boolean);

    const validCoord=v=>v>=-10000&&v<=10000;

    if(
        !validCoord(next.x)||
        !validCoord(next.y)||
        next.w<40||
        next.h<30||
        children.some(c=>
            !validCoord(c.x)||!validCoord(c.y)
        )
    )return;

    Object.assign(n,next);

    for(const c of children){
        c.element.x=c.x;
        c.element.y=c.y;
    }

    draw();
    props();
}

// Dibujar el lienzo y la selección.

function draw(){

    scene.replaceChildren();
    overlay.replaceChildren();

    for(const e of data.edges){
        drawEdge(e,scene);
    }

    for(const n of data.nodes.filter(n=>
        n.type==='component'||n.type==='note'
    )){
        drawNode(n,scene);
    }

    for(const n of data.nodes.filter(n=>
        !['component','note'].includes(n.type)
    )){
        drawNode(n,scene);
    }

    const active=selected();

    if(active){

        if(active.type in nodeNames){

            el('rect',{
                x:active.x-4,
                y:active.y-4,
                width:active.w+8,
                height:active.h+8,
                fill:'none',
                stroke:'#2563eb',
                'stroke-width':1.5,
                'stroke-dasharray':'4 3',
                'pointer-events':'none'
            },overlay);

        }else{

            const a=byId(active.source);
            const b=byId(active.target);

            if(a&&b){

                const d=validAssembly(active)
                    ?`M${center(a).x} ${center(a).y} L${center(b).x} ${center(b).y}`
                    :edgeGeometry(active,a,b).d;

                el('path',{
                    d,
                    stroke:'#2563eb',
                    'stroke-width':4,
                    'stroke-opacity':.45,
                    fill:'none',
                    'pointer-events':'none'
                },overlay);
            }
        }
    }

    if(origin){

        const n=byId(origin);

        if(n){
            el('rect',{
                x:n.x-5,
                y:n.y-5,
                width:n.w+10,
                height:n.h+10,
                fill:'none',
                stroke:'#16a34a',
                'stroke-width':2,
                'stroke-dasharray':'4 3',
                'pointer-events':'none'
            },overlay);
        }
    }

    connectionHandles();

    if(
        active&&
        byId(active.id)&&
        ['component','note'].includes(active.type)&&
        tool.kind==='select'
    ){
        drawResizeHandles(active);
    }

    if(active&&!byId(active.id)&&tool.kind==='select'){
        relationHandles(active);
    }

    if(drag?.kind==='edge-end'&&drag.point){

        const e=data.edges.find(x=>x.id===drag.id);
        const points=e&&relationPoints(e);

        if(points){

            const a=drag.end==='source'
                ?points.q:points.p;

            const p=drag.point;

            el('path',{
                d:`M${a.x} ${a.y} L${p.x} ${p.y}`,
                stroke:'#2563eb',
                'stroke-width':1.7,
                'stroke-dasharray':'5 3',
                fill:'none',
                'pointer-events':'none'
            },overlay);
        }
    }

    if(drag?.kind==='attach'&&drag.point){

        const a=attachHandle(byId(drag.id));

        el('path',{
            d:`M${a.x} ${a.y} L${drag.point.x} ${drag.point.y}`,
            stroke:'#2563eb',
            'stroke-width':1.7,
            'stroke-dasharray':'5 3',
            fill:'none',
            'pointer-events':'none'
        },overlay);
    }

    $('element-count').textContent=
        `${data.nodes.length} elementos · ${data.edges.length} relaciones`;

    updateButtons();
}

function transform(){

    const t=`translate(${view.x} ${view.y}) scale(${view.z})`;

    scene.setAttribute('transform',t);
    overlay.setAttribute('transform',t);

    $('zoom-value').textContent=
        Math.round(view.z*100)+'%';
}

function updateButtons(){

    const dirty=loaded&&saved!==fingerprint();

    $('save-status').textContent=
        !loaded?'Cargando…':
        saving?'Guardando…':
        dirty?'Cambios sin guardar':'Guardado';

    $('save').disabled=!loaded||saving||!dirty;
    $('export').disabled=!loaded;
    $('undo').disabled=!history.length;
    $('redo').disabled=!future.length;
    $('delete').disabled=!selected();
}

function notify(msg='',ok=false){

    $('editor-message').textContent=msg;

    $('editor-message').classList.toggle(
        'success',ok
    );
}

// Historial de modificaciones.

function commit(before){

    if(before===snapshot())return;

    history.push(before);

    if(history.length>80)history.shift();

    future=[];

    draw();
}

function change(fn){

    const before=snapshot();

    fn();

    commit(before);
    props();
}

function setSelection(k){

    selection=k;

    draw();
    props();
}

function undo(){

    if(!history.length)return;

    future.push(snapshot());

    data=JSON.parse(history.pop());

    selection=null;
    origin=null;

    draw();
    props();
}

function redo(){

    if(!future.length)return;

    history.push(snapshot());

    data=JSON.parse(future.pop());

    selection=null;
    origin=null;

    draw();
    props();
}

// Herramientas del editor.

function setTool(kind,type){

    tool={kind,type};

    origin=null;

    for(const b of document.querySelectorAll(
        '[data-node],[data-edge]'
    )){

        b.classList.toggle(
            'active',
            kind==='node'&&b.dataset.node===type||
            kind==='edge'&&b.dataset.edge===type
        );
    }

    $('select-tool').classList.toggle(
        'active',kind==='select'
    );

    $('pan-tool').classList.toggle(
        'active',kind==='pan'
    );

    svg.style.cursor=
        kind==='pan'?'grab':
        kind==='select'?'default':'crosshair';

    $('canvas-hint').textContent=
        kind==='node'
            ?'Haz clic para colocar: '+nodeNames[type]
        :kind==='edge'
            ?'Selecciona el elemento de origen.'
        :kind==='pan'
            ?'Arrastra el lienzo para desplazarlo.'
        :data.nodes.length
            ?'Arrastra elementos o selecciona una relación para mover sus extremos.'
            :'Selecciona un elemento de la izquierda para comenzar.';

    draw();
}

function world(e){

    const r=svg.getBoundingClientRect();

    return {
        x:(e.clientX-r.left-view.x)/view.z,
        y:(e.clientY-r.top-view.y)/view.z
    };
}

function addNode(type,p){

    if(!definitions[type]||data.nodes.length>=400){
        return notify('Límite de 400 elementos.');
    }

    const [w,h,label]=definitions[type];

    const n={
        id:uid(),
        type,
        x:clamp(p.x-w/2,-10000,10000),
        y:clamp(p.y-h/2,-10000,10000),
        w,h,label,
        color:type==='note'?'#fef3c7':'#ffffff',
        parent:null
    };

    if(UML.attachable(n)){

        const component=nearestComponent(p.x,p.y);

        if(component){

            n.parent=component.id;

            snapTo(n,component,p.x,p.y);

        }else if(type==='port'){

            return notify(
                'Coloca el puerto sobre el borde de un componente.'
            );
        }
    }

    change(()=>data.nodes.push(n));

    setTool('select');
    setSelection(n.id);

    notify(
        UML.isInterface(n)&&!n.parent
        ?'Arrastra la punta azul hasta un componente para asociar la interfaz.'
        :''
    );
}

function addEdge(k){

    if(!byId(k))return;

    if(!origin){

        origin=k;

        $('canvas-hint').textContent=
            'Ahora selecciona el elemento de destino.';

        draw();

        return;
    }

    if(data.edges.length>=800){
        return notify('Límite de 800 relaciones.');
    }

    const e={
        id:uid(),
        type:tool.type,
        source:origin,
        target:k,
        label:''
    };

    const issue=UML.edgeIssue(
        e,data.nodes,data.edges
    );

    if(issue)return notify(issue);

    change(()=>data.edges.push(e));

    setTool('select');
    setSelection(e.id);

    notify();
}

function affectedIssue(n){

    return data.edges
        .filter(e=>e.source===n.id||e.target===n.id)
        .map(e=>UML.edgeIssue(e,data.nodes,data.edges))
        .find(Boolean);
}

function associate(n,parent,p){

    const issue=UML.parentIssue(n,parent);

    if(issue)return notify(issue);

    const before=snapshot();

    n.parent=parent?.id||null;

    if(parent){
        snapTo(n,parent,p.x,p.y);
    }

    const error=affectedIssue(n);

    if(error){

        data=JSON.parse(before);

        draw();
        props();

        return notify(error);
    }

    commit(before);

    draw();
    props();

    notify(
        parent
        ?'Elemento asociado al componente.'
        :'Interfaz separada.',
        true
    );
}

function remove(){

    const n=selected();

    if(!n)return;

    change(()=>{

        if(byId(n.id)){

            const ids=new Set([
                n.id,
                ...data.nodes
                    .filter(x=>x.parent===n.id)
                    .map(x=>x.id)
            ]);

            data.nodes=data.nodes.filter(
                x=>!ids.has(x.id)
            );

            data.edges=data.edges.filter(e=>
                !ids.has(e.source)&&!ids.has(e.target)
            );

        }else{

            data.edges=data.edges.filter(
                e=>e.id!==n.id
            );
        }

        selection=null;
    });
}

// Panel lateral de propiedades.

function props(){

    const n=selected();

    $('props').classList.toggle('hidden',!n);
    $('no-selection').classList.toggle('hidden',!!n);

    if(!n)return;

    const isNode=!!byId(n.id);

    $('element-type').textContent=
        (isNode?nodeNames:edgeNames)[n.type];

    $('prop-label').value=n.label;
    $('prop-label').maxLength=isNode?200:150;

    $('node-props').classList.toggle(
        'hidden',!isNode
    );

    if(!isNode)return;

    $('prop-color').value=n.color;

    $('color-field').classList.toggle(
        'hidden',
        ['provided','required'].includes(n.type)
    );

    const resize=['component','note'].includes(n.type);

    $('size-fields').classList.toggle(
        'hidden',!resize
    );

    $('prop-w').value=n.w;
    $('prop-h').value=n.h;

    const attach=['port','provided','required'].includes(n.type);

    $('parent-field').classList.toggle(
        'hidden',!attach
    );

    if(attach){

        const select=$('prop-parent');

        select.replaceChildren(
            new Option(
                n.type==='port'
                ?'Selecciona un componente'
                :'Sin componente',
                ''
            )
        );

        if(n.type==='port'&&n.parent){
            select.options[0].disabled=true;
        }

        for(const c of data.nodes.filter(
            x=>x.type==='component'
        )){

            select.append(
                new Option(c.label||'Componente',c.id)
            );
        }

        select.value=n.parent||'';
    }
}

// Edición de textos.

function editLabel(n,value){

    if(!n)return 'Selecciona un elemento.';

    const max=byId(n.id)?200:150;

    if(
        [...value].length>max||
        /[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)
    ){
        return 'Texto inválido. Máximo '+max+' caracteres.';
    }

    const before=snapshot();

    n.label=value;

    const issue=byId(n.id)&&UML.isInterface(n)
        ?affectedIssue(n):null;

    if(issue){

        data=JSON.parse(before);

        draw();
        props();

        return issue;
    }

    commit(before);
    props();
    notify();

    return null;
}

$('prop-label').onchange=e=>{

    const issue=editLabel(
        selected(),e.target.value
    );

    if(issue){

        props();
        notify(issue);
    }
};

let quickId=null;

function quickEdit(k){

    const n=byId(k)||data.edges.find(e=>e.id===k);

    if(!n||$('label-dialog').open)return;

    setSelection(k);

    quickId=k;

    const input=$('quick-label');

    input.maxLength=byId(k)?200:150;
    input.value=n.label;

    $('label-dialog-title').textContent=
        'Editar texto · '+(
            nodeNames[n.type]||edgeNames[n.type]
        );

    $('label-error').textContent='';

    $('label-dialog').showModal();

    input.focus();
    input.select();
}

$('label-form').onsubmit=e=>{

    e.preventDefault();

    const n=byId(quickId)||
        data.edges.find(x=>x.id===quickId);

    const issue=editLabel(
        n,$('quick-label').value
    );

    if(issue){

        $('label-error').textContent=issue;

        return;
    }

    $('label-dialog').close();
};

$('label-cancel').onclick=()=>
    $('label-dialog').close();

$('label-dialog').addEventListener('close',()=>{

    quickId=null;

    svg.focus();
});

$('quick-label').addEventListener('keydown',e=>{

    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){

        e.preventDefault();

        $('label-form').requestSubmit();
    }
});

$('prop-color').onchange=e=>{

    const n=selected();

    if(n)change(()=>n.color=e.target.value);
};

for(const [field,key,min] of [
    ['prop-w','w',40],
    ['prop-h','h',30]
]){

    $(field).onchange=e=>{

        const n=selected();

        if(!n)return;

        const val=Number(e.target.value);

        if(!Number.isFinite(val))return props();

        change(()=>{

            n[key]=clamp(val,min,1600);

            for(const child of data.nodes.filter(
                x=>x.parent===n.id
            )){

                const c=center(child);

                snapTo(child,n,c.x,c.y);
            }
        });
    };
}

$('prop-parent').onchange=e=>{

    const n=selected();

    if(!n)return;

    associate(
        n,byId(e.target.value),center(n)
    );

    props();
};

// Inicio del arrastre.

svg.addEventListener('pointerdown',e=>{

    if(!loaded||e.button!==0&&e.button!==1)return;

    const resizeHandle=e.target.closest?.('[data-resize]');

    if(
        resizeHandle&&
        tool.kind==='select'&&
        e.button===0
    ){

        const n=byId(resizeHandle.dataset.resize);

        if(!n)return;

        e.preventDefault();

        selection=n.id;

        drag=startResize(
            n,
            resizeHandle.dataset.direction,
            world(e)
        );

        svg.setPointerCapture(e.pointerId);

        return;
    }

    const target=e.target.closest?.('[data-id]')
        ?.dataset.id;

    const p=world(e);

    const handle=e.target.closest?.('[data-attach]')
        ?.dataset.attach;

    const edgeHandle=e.target.closest?.(
        '[data-edge-handle]'
    );

    if(edgeHandle&&tool.kind==='select'&&e.button===0){

        selection=edgeHandle.dataset.edgeHandle;

        drag={
            kind:'edge-end',
            id:selection,
            end:edgeHandle.dataset.end,
            point:p,
            start:p
        };

        svg.setPointerCapture(e.pointerId);

        draw();
        props();

        return;
    }

    if(handle&&tool.kind==='select'&&e.button===0){

        selection=handle;

        drag={
            kind:'attach',
            id:handle,
            point:p
        };

        svg.setPointerCapture(e.pointerId);

        draw();
        props();

        return;
    }

    if(tool.kind==='pan'||e.button===1){

        drag={
            kind:'pan',
            x:e.clientX,
            y:e.clientY,
            vx:view.x,
            vy:view.y
        };

        svg.setPointerCapture(e.pointerId);

        return;
    }

    if(tool.kind==='node'){

        addNode(tool.type,p);

        return;
    }

    if(tool.kind==='edge'){

        addEdge(target||handle);

        return;
    }

    setSelection(target||null);

    const n=byId(target);

    if(n){

        drag={
            kind:'node',
            id:n.id,
            start:p,
            x:n.x,
            y:n.y,
            before:snapshot(),
            children:data.nodes
                .filter(x=>x.parent===n.id)
                .map(x=>({
                    id:x.id,
                    x:x.x,
                    y:x.y
                }))
        };

        svg.setPointerCapture(e.pointerId);
    }
});

// Movimiento durante el arrastre.

svg.addEventListener('pointermove',e=>{

    if(!drag)return;

    if(drag.kind==='resize'){

        resizeNode(drag,world(e));

        return;
    }

    if(drag.kind==='attach'||drag.kind==='edge-end'){

        drag.point=world(e);

        draw();

        return;
    }

    if(drag.kind==='pan'){

        view.x=drag.vx+e.clientX-drag.x;
        view.y=drag.vy+e.clientY-drag.y;

        transform();

        return;
    }

    const n=byId(drag.id);
    const p=world(e);

    if(!n)return;

    const dx=p.x-drag.start.x;
    const dy=p.y-drag.start.y;

    if(
        Math.abs(dx)+Math.abs(dy)<1&&
        drag.before===snapshot()
    )return;

    n.x=clamp(drag.x+dx,-10000,10000);
    n.y=clamp(drag.y+dy,-10000,10000);

    if(n.parent){

        const c=center(n);

        snapTo(
            n,byId(n.parent),c.x,c.y
        );
    }

    for(const child of drag.children){

        const x=byId(child.id);

        if(x){

            x.x=clamp(
                child.x+n.x-drag.x,
                -10000,10000
            );

            x.y=clamp(
                child.y+n.y-drag.y,
                -10000,10000
            );
        }
    }

    draw();
});

// Finalización del arrastre.

function endDrag(e){

    if(!drag)return;

    const d=drag;

    drag=null;

    if(d.kind==='resize'){

        if(e.type==='pointerup'){

            const issue=UML.diagramIssue(data);

            if(issue){

                data=JSON.parse(d.before);

                notify(issue);

            }else{

                commit(d.before);
            }

        }else{

            data=JSON.parse(d.before);
        }

        draw();
        props();

        return;
    }

    if(d.kind==='edge-end'){

        const p=e.type==='pointerup'?world(e):null;

        if(
            p&&Math.hypot(
                p.x-d.start.x,
                p.y-d.start.y
            )*view.z>3
        ){
            reconnect(d,p);
        }

        draw();
        props();

        return;
    }

    if(d.kind==='attach'){

        const n=byId(d.id);
        const p=e.type==='pointerup'?world(e):null;

        const parent=p&&nearestComponent(p.x,p.y);

        if(n&&parent){

            associate(n,parent,p);

        }else{

            draw();

            notify(
                'Suelta la punta sobre un componente para asociarla.'
            );
        }

        return;
    }

    if(d.kind==='node'){

        const n=byId(d.id);

        if(
            n&&UML.attachable(n)&&!n.parent&&
            e.type==='pointerup'&&
            d.before!==snapshot()
        ){

            const p=center(n);

            const parent=nearestComponent(p.x,p.y);

            if(parent){

                n.parent=parent.id;

                snapTo(n,parent,p.x,p.y);
            }
        }

        commit(d.before);

        draw();
        props();
    }
}

svg.addEventListener('pointerup',endDrag);
svg.addEventListener('pointercancel',endDrag);
svg.addEventListener('lostpointercapture',endDrag);

// Edición mediante doble clic.

let clickStart=null;
let lastClick=null;

svg.addEventListener('pointerdown',e=>{

    clickStart=null;

    if(
        !loaded||
        tool.kind!=='select'||
        e.button!==0||
        e.target.closest?.(
            '[data-attach],[data-edge-handle],[data-resize]'
        )
    ){

        lastClick=null;

        return;
    }

    const k=e.target.closest?.('[data-id]')?.dataset.id;

    if(!k){

        lastClick=null;

        return;
    }

    clickStart={
        id:k,
        x:e.clientX,
        y:e.clientY,
        pointerId:e.pointerId,
        moved:false
    };

},true);

svg.addEventListener('pointermove',e=>{

    if(
        clickStart&&
        e.pointerId===clickStart.pointerId&&
        Math.hypot(
            e.clientX-clickStart.x,
            e.clientY-clickStart.y
        )>5
    ){

        clickStart.moved=true;
    }

},true);

svg.addEventListener('pointercancel',()=>{

    clickStart=null;
    lastClick=null;
});

svg.addEventListener('pointerup',e=>{

    const c=clickStart;

    clickStart=null;

    if(
        !c||
        c.pointerId!==e.pointerId||
        c.moved||
        Math.hypot(
            e.clientX-c.x,
            e.clientY-c.y
        )>5
    ){

        lastClick=null;

        return;
    }

    const now=performance.now();

    if(
        lastClick&&
        lastClick.id===c.id&&
        now-lastClick.time<=500&&
        Math.hypot(
            c.x-lastClick.x,
            c.y-lastClick.y
        )<=8
    ){

        lastClick=null;

        quickEdit(c.id);

    }else{

        lastClick={
            ...c,
            time:now
        };
    }
});

// Zoom y ajuste del lienzo.

function zoom(
    next,
    x=svg.clientWidth/2,
    y=svg.clientHeight/2
){

    const z=clamp(next,.2,3);

    view.x=x-(x-view.x)*z/view.z;
    view.y=y-(y-view.y)*z/view.z;
    view.z=z;

    transform();

    if(selected()){
        draw();
    }
}

svg.addEventListener('wheel',e=>{

    e.preventDefault();

    const r=svg.getBoundingClientRect();

    zoom(
        view.z*(e.deltaY<0?1.1:.9),
        e.clientX-r.left,
        e.clientY-r.top
    );

},{passive:false});

function bounds(){

    if(!data.nodes.length){
        return {x:0,y:0,w:800,h:500};
    }

    const b=scene.getBBox();

    return {
        x:b.x-30,
        y:b.y-30,
        w:Math.max(80,b.width+60),
        h:Math.max(80,b.height+60)
    };
}

function fit(){

    const b=bounds();

    view.z=clamp(
        Math.min(
            svg.clientWidth/b.w,
            svg.clientHeight/b.h
        ),.2,1.5
    );

    view.x=(svg.clientWidth-b.w*view.z)/2-b.x*view.z;
    view.y=(svg.clientHeight-b.h*view.z)/2-b.y*view.z;

    transform();
    draw();
}

// Guardado del diagrama.

async function save(){

    if(!loaded||saving)return;

    const issue=UML.diagramIssue(data);

    if(issue)return notify(issue);

    const nombre=$('title-input').value.trim();

    if(!nombre){
        return notify('Escribe un nombre para el diagrama.');
    }

    $('title-input').value=nombre;

    const f=fingerprint();

    const payload={
        nombre,
        contenido_json:JSON.parse(snapshot())
    };

    saving=true;

    updateButtons();

    try{

        await api('/api/diagrams/'+id,{
            method:'PUT',
            body:payload
        });

        saved=f;

        notify('Diagrama guardado.',true);

    }catch(e){

        notify(e.message);

    }finally{

        saving=false;

        updateButtons();
    }
}

// Exportación de diagramas.

function download(blob,name){

    const url=URL.createObjectURL(blob);

    const a=document.createElement('a');

    a.href=url;
    a.download=name;

    document.body.append(a);

    a.click();
    a.remove();

    setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function exportSVG(){

    const b=bounds();

    const s=el('svg',{
        xmlns:NS,
        width:Math.ceil(b.w),
        height:Math.ceil(b.h),
        viewBox:`${b.x} ${b.y} ${b.w} ${b.h}`
    });

    el('rect',{
        x:b.x,
        y:b.y,
        width:b.w,
        height:b.h,
        fill:'#ffffff'
    },s);

    const c=scene.cloneNode(true);

    c.removeAttribute('transform');
    c.removeAttribute('id');

    s.append(c);

    return {
        blob:new Blob(
            [new XMLSerializer().serializeToString(s)],
            {type:'image/svg+xml;charset=utf-8'}
        ),
        b
    };
}

async function exportFile(format){

    if(!['png','jpg','pdf'].includes(format))return;

    const issue=UML.diagramIssue(
        data,{complete:true}
    );

    if(issue)return notify(issue);

    if(!data.nodes.length){

        return notify(
            'Agrega al menos un elemento antes de exportar.'
        );
    }

    const name=(
        $('title-input').value.trim()||'diagrama'
    ).replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_');

    const {blob,b}=exportSVG();

    const url=URL.createObjectURL(blob);

    try{

        const img=new Image();

        img.src=url;

        await img.decode();

        const scale=Math.min(
            3,4096/Math.max(b.w,b.h)
        );

        const canvas=document.createElement('canvas');

        canvas.width=Math.max(1,Math.ceil(b.w*scale));
        canvas.height=Math.max(1,Math.ceil(b.h*scale));

        const ctx=canvas.getContext('2d');

        ctx.fillStyle='#fff';

        ctx.fillRect(
            0,0,canvas.width,canvas.height
        );

        ctx.drawImage(
            img,0,0,canvas.width,canvas.height
        );

        if(format==='pdf'){

            if(!window.jspdf?.jsPDF){

                throw new Error(
                    'No se cargó jsPDF. Ejecuta npm install y recarga.'
                );
            }

            const pdf=new window.jspdf.jsPDF({
                orientation:b.w>=b.h
                    ?'landscape':'portrait',
                unit:'mm',
                format:'a4'
            });

            const w=pdf.internal.pageSize.getWidth();
            const h=pdf.internal.pageSize.getHeight();

            const ratio=Math.min(
                (w-20)/b.w,
                (h-20)/b.h
            );

            const pw=b.w*ratio;
            const ph=b.h*ratio;

            pdf.addImage(
                canvas.toDataURL('image/png'),
                'PNG',
                (w-pw)/2,
                (h-ph)/2,
                pw,ph
            );

            pdf.save(name+'.pdf');

        }else{

            const out=await new Promise(r=>
                canvas.toBlob(
                    r,
                    format==='jpg'?'image/jpeg':'image/png',
                    .94
                )
            );

            if(!out){

                throw new Error(
                    'No se pudo crear la imagen.'
                );
            }

            download(out,name+'.'+format);
        }

        notify('Diagrama exportado.',true);

    }finally{

        URL.revokeObjectURL(url);
    }
}

// Arrastre de elementos desde la paleta.

let paletteDrag=null;

for(const b of document.querySelectorAll('[data-node]')){

    b.onclick=()=>setTool('node',b.dataset.node);

    b.addEventListener('dragstart',e=>{

        if(!loaded){

            e.preventDefault();

            return;
        }

        paletteDrag=b.dataset.node;

        e.dataTransfer.effectAllowed='copy';

        e.dataTransfer.setData(
            'application/x-nexouml-node',
            paletteDrag
        );

        e.dataTransfer.setData(
            'text/plain',
            paletteDrag
        );
    });

    b.addEventListener('dragend',()=>{

        paletteDrag=null;

        svg.classList.remove('drop-ready');
    });
}

svg.addEventListener('dragover',e=>{

    if(!loaded||!paletteDrag)return;

    e.preventDefault();

    e.dataTransfer.dropEffect='copy';

    svg.classList.add('drop-ready');
});

svg.addEventListener('dragleave',e=>{

    if(!svg.contains(e.relatedTarget)){

        svg.classList.remove('drop-ready');
    }
});

svg.addEventListener('drop',e=>{

    if(!loaded||!paletteDrag)return;

    e.preventDefault();

    const type=paletteDrag;

    paletteDrag=null;

    svg.classList.remove('drop-ready');

    addNode(type,world(e));
});

for(const b of document.querySelectorAll('[data-edge]')){

    b.onclick=()=>setTool('edge',b.dataset.edge);
}

// Botones del editor.

$('select-tool').onclick=()=>setTool('select');
$('pan-tool').onclick=()=>setTool('pan');

$('undo').onclick=undo;
$('redo').onclick=redo;
$('delete').onclick=remove;
$('prop-delete').onclick=remove;

$('zoom-out').onclick=()=>zoom(view.z/1.2);
$('zoom-in').onclick=()=>zoom(view.z*1.2);

$('fit').onclick=fit;
$('save').onclick=save;

$('title-input').oninput=updateButtons;

$('export').onchange=async e=>{

    const format=e.target.value;

    e.target.value='';

    if(!format)return;

    try{

        await exportFile(format);

    }catch(err){

        notify(err.message);
    }
};

// Atajos del teclado.

window.addEventListener('keydown',e=>{

    if(!loaded||$('label-dialog').open)return;

    const mod=e.ctrlKey||e.metaKey;

    if(mod&&e.key.toLowerCase()==='s'){

        e.preventDefault();

        save();

        return;
    }

    if(
        ['INPUT','TEXTAREA','SELECT'].includes(
            document.activeElement?.tagName
        )
    )return;

    if(mod&&e.key.toLowerCase()==='z'){

        e.preventDefault();

        e.shiftKey?redo():undo();

    }else if(mod&&e.key.toLowerCase()==='y'){

        e.preventDefault();

        redo();

    }else if(
        e.key==='Delete'||e.key==='Backspace'
    ){

        e.preventDefault();

        remove();

    }else if(e.key==='Escape'){

        setTool('select');
        setSelection(null);
    }
});

// Advertencia de cambios sin guardar.

window.addEventListener('beforeunload',e=>{

    if(loaded&&saved!==fingerprint()){

        e.preventDefault();

        e.returnValue='';
    }
});

// Inicialización del editor.

(async()=>{

    try{

        if(!await session(true))return;

        if(!id||!/^\d+$/.test(id)){

            throw new Error(
                'No se indicó un diagrama válido.'
            );
        }

        const d=await api('/api/diagrams/'+id);

        if(
            d.contenido_json?.version!==1||
            !Array.isArray(d.contenido_json.nodes)||
            !Array.isArray(d.contenido_json.edges)
        ){

            throw new Error(
                'El contenido del diagrama tiene un formato incompatible.'
            );
        }

        data=d.contenido_json;

        $('title-input').value=d.nombre;

        loaded=true;

        saved=fingerprint();

        draw();
        props();

        if(data.nodes.length){

            fit();

        }else{

            transform();
        }

        setTool('select');

        const issue=UML.diagramIssue(data);

        if(issue){

            notify('Diagrama anterior: '+issue);
        }

    }catch(e){

        notify(e.message);

        $('save-status').textContent='No disponible';
    }

})();