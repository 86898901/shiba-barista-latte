// One canvas, in design coordinates. Paint at triple resolution before box filtering.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'

const S=3, W=1024*S, pixels=new Uint32Array(W*W)
const rgb=h=>parseInt(h,16)
const clamp=t=>Math.max(0,Math.min(1,t))
function blend(a,b,t){
  const u=1-t
  return (Math.round((a>>16)*u+(b>>16)*t)<<16) |
    (Math.round(((a>>8)&255)*u+((b>>8)&255)*t)<<8) |
    Math.round((a&255)*u+(b&255)*t)
}
function ramp(f,colors){
  const c=colors.map(rgb)
  return (x,y)=>{
    const t=clamp(f(x,y))*(c.length-1), i=Math.min(c.length-2,Math.floor(t))
    return blend(c[i],c[i+1],t-i)
  }
}
const V=(a,b,...c)=>ramp((x,y)=>(y-a)/(b-a),c)
const H=(a,b,...c)=>ramp((x,y)=>(x-a)/(b-a),c)
const R=(a,b,w,h,...c)=>ramp((x,y)=>Math.hypot((x-a)/w,(y-b)/h),c)
function span(y,l,r,c,alpha=1){
  if(y<0||y>=W)return
  let i=Math.max(0,Math.ceil(l-.5)), n=Math.min(W,Math.ceil(r-.5))
  if(i>=n)return
  const row=W*y
  if(typeof c==='number'&&alpha===1){pixels.fill(c,row+i,row+n);return}
  for(;i<n;i++){
    const k=row+i,v=typeof c==='number'?c:c((i+.5)/S,(y+.5)/S)
    pixels[k]=alpha===1?v:blend(pixels[k],v,alpha)
  }
}
function fill(p,c,a=1){
  if(!c)return
  if(typeof c==='string')c=rgb(c)
  let low=W,high=0
  const edges=[]
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
    let x=p[j]*S,y=p[j+1]*S,X=p[i]*S,Y=p[i+1]*S
    if(y>Y){[x,X]=[X,x];[y,Y]=[Y,y]}
    if(Y===y)continue
    edges.push([x,y,Y,(X-x)/(Y-y)])
    low=Math.min(low,y);high=Math.max(high,Y)
  }
  const xs=[]
  for(let y=Math.max(0,Math.ceil(low-.5));y<Math.min(W,high-.5);y++){
    xs.length=0
    for(const [x,y0,y1,d] of edges)if(y+.5>=y0&&y+.5<y1)xs.push(x+d*(y+.5-y0))
    xs.sort((a,b)=>a-b)
    for(let j=0;j<xs.length;j+=2)span(y,xs[j],xs[j+1],c,a)
  }
}
function disk(x,y,r,c){
  x*=S;y*=S;r*=S
  for(let j=Math.ceil(y-r-.5);j<y+r-.5;j++){
    const w=Math.sqrt(Math.max(0,r*r-(j+.5-y)**2))
    span(j,x-w,x+w,c)
  }
}
function stroke(p,c,w,close=false){
  if(typeof c==='string')c=rgb(c)
  const r=w/2
  for(let i=0;i<p.length;i+=2){
    const x=p[i], y=p[i+1], j=(i+2)%p.length
    disk(x,y,r,c)
    if(!j&&!close)break
    const X=p[j],Y=p[j+1],d=Math.hypot(X-x,Y-y)
    if(!d)continue
    const u=(y-Y)*r/d,v=(X-x)*r/d
    fill([x+u,y+v,X+u,Y+v,X-u,Y-v,x-u,y-v],c)
  }
}
// A compact absolute path dialect. Subdivide curves by control polygon length.
function path(s){
  const t=s.match(/[MLQC]|-?[\d.]+/g),p=[]
  let i=0,x=0,y=0
  const num=()=>Number(t[i++])
  while(i<t.length){
    const op=t[i++]
    if(op==='M'||op==='L'){x=num();y=num();p.push(x,y);continue}
    if(op!=='C'&&op!=='Q')throw Error(s)
    let a=num(),b=num(),c=num(),d=num(),X=c,Y=d
    if(op==='C'){X=num();Y=num()}
    else {c=(X+2*a)/3;d=(Y+2*b)/3;a=(x+2*a)/3;b=(y+2*b)/3}
    const n=Math.ceil((Math.hypot(x-a,y-b)+Math.hypot(a-c,b-d)+Math.hypot(c-X,d-Y))/5)+3
    for(let j=1;j<=n;j++){
      const u=j/n,v=1-u
      p.push(v**3*x+3*v*v*u*a+3*v*u*u*c+u**3*X,v**3*y+3*v*v*u*b+3*v*u*u*d+u**3*Y)
    }
    x=X;y=Y
  }
  return p
}
const ink='402028',cream='fff4d6',white='fffef1'
function shape(p,c,w=0,k=ink,a=1){
  fill(p,c,a)
  if(w)stroke(p,k,w,true)
}
const P=(s,...args)=>shape(path(s),...args)
const L=(s,c=ink,w=6)=>stroke(path(s),c,w)
function E(x,y,rx,ry,c,w=0,k=ink,angle=0,a=1){
  const p=[],n=Math.ceil(18+Math.sqrt(Math.max(rx,ry))*9)
  for(let i=0;i<n;i++){
    const u=rx*Math.cos(i*2*Math.PI/n),v=ry*Math.sin(i*2*Math.PI/n)
    p.push(x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle))
  }
  shape(p,c,w,k,a)
}
const box=(x,y,w,h,c)=>fill([x,y,x+w,y,x+w,y+h,x,y+h],c)
function gleam(x,y,r,c=cream){
  const p=[]
  for(let i=0;i<8;i++){
    const u=i*Math.PI/4,d=i%2?.29*r:r
    p.push(x+Math.cos(u)*d*.8,y+Math.sin(u)*d)
  }
  fill(p,c)
}
// Café interior
box(0,0,1024,1024,V(0,820,'8e4137','e88349','ffd27c'))
function glow(x,y,r,c,a){
  const col=rgb(c)
  for(let j=Math.max(0,(y-r)*S);j<Math.min(W,(y+r)*S);j++){
    for(let i=Math.max(0,(x-r)*S);i<Math.min(W,(x+r)*S);i++){
      const t=1-((j/S-y)**2+(i/S-x)**2)/(r*r)
      if(t>0)pixels[j*W+i]=blend(pixels[j*W+i],col,t*t*a)
    }
  }
}
for(const x of [-22,1010]){
  E(x,331,209,230,'b35b3d')
  E(x,331,192,213,'703737')
  box(x-192,331,384,450,'703737')
  const sky=V(140,625,'fff6bc','ffcb71','ef8050')
  E(x,331,174,191,sky)
  box(x-174,331,348,360,sky)
  box(x-180,354,360,13,'a05138')
  box(x-63,147,13,500,'a05138')
}
for(const [x,y,r] of [[29,308,40],[75,401,18],[986,420,29],[906,343,12],[970,487,13],[165,279,12],[912,260,19]])
  E(x,y,r,r,cream,0,ink,0,.35)
box(0,593,1024,230,V(593,790,'743333','ad5337','642c30'))
box(0,571,1024,22,'763632')
box(0,567,1024,9,'ffbf67')
for(const [x,y,r] of [[103,163,92],[965,103,59]]){
  glow(x,y,239,'ffc556',.65)
  L('M'+x+' -10 L'+x+' '+y,ink,9)
  E(x,y-54,18,24,'cc7440',6)
  E(x,y,34,36,'ffffcf',5,'f9ae4d')
  P(`M${x-r} ${y} Q${x-r*.6} ${y-120} ${x+r} ${y}`,V(y-62,y,'376060','203539'),7)
  E(x,y,r,13,'ffcf69',6)
  E(x,y,r*.72,7,'fffac5')
  glow(x,y+19,124,'fff09a',.44)
}
for(const [x,y,r] of [[208,78,14],[51,252,11],[943,304,17],[989,278,8],[147,339,19]])gleam(x,y,r)

// Body, apron and stitched bib
const coat=V(472,805,'ffb244','e87a25','a23c20')
const pine=H(221,887,'16443f','358363','21604d','103335')
P('M115 836 Q120 559 377 478 L739 459 Q969 493 987 840',coat,12)
P('M226 834 L276 624 L303 491 L369 462 L343 599 L753 596 L767 468 L830 498 L827 626 L891 839',pine,11)
L('M245 808 L291 630 L317 501','7ebb86',4)
P('M256 684 L402 677 L405 775 Q314 861 252 770','225346',7,'112f31')
L('M263 699 L390 693','83bc86',4)
for(let i=0;i<5;i++)L(`M265 ${716+i*10} L265 ${721+i*10}`,'d5cf88',3)
for(const x of [311,802]){
  E(x,593,16,16,'db7835',6)
  E(x-3,589,10,10,'ffda76')
}
P('M349 484 Q446 610 598 625 Q743 578 790 465',V(526,633,'962337','e94632'),10)
L('M451 573 Q511 612 597 611 L668 583','ff9560',5)
E(596,588,38,39,'ffb642',8)
E(596,588,29,31,'ffdb76',4,'bc5c24')
E(596,591,14,22,'643127',0,ink,.65)
L('M607 575 C589 581 604 599 583 607','ffb642',4)
// Ears with warm reflected light
const fur=R(480,204,412,365,'ffbd50','f68b28','cb4a1b')
P('M247 312 C208 227 222 63 263 37 Q299 12 463 165 L403 298',V(30,265,'893720','e36a22','ffa831'),13)
P('M265 244 Q242 141 277 84 Q307 81 393 187','7b332b',8)
P('M272 222 Q265 169 284 118 L313 166 L314 144 L365 203','fa9674')
L('M242 174 Q243 84 269 54 Q282 47 308 65','ffbd5b',7)
P('M650 178 C721 108 813 29 847 60 Q894 103 868 335 L705 282',V(57,277,'813224','db5b1e','ff9d27'),13)
P('M714 207 Q788 100 830 102 Q858 173 833 269','7b332b',8)
P('M736 213 L794 161 L790 188 L822 139 Q834 181 823 247','f98d69')
L('M750 116 Q822 51 839 76 Q851 92 856 137','ffc157',7)
// Cheek tufts
const head='M228 333 L210 345 Q216 313 254 277 C294 157 407 117 516 125 L501 112 Q550 110 577 129 L571 116 Q608 121 623 138 Q785 146 853 287 Q887 310 901 357 L882 348 Q914 390 911 416 L890 405 Q894 437 867 461 L870 442 C823 528 680 572 548 567 C376 563 240 502 210 423 L191 434 Q187 398 211 370 L188 381 Q199 349 228 333'
P(head,fur)
P('M198 393 Q228 342 298 346 C371 340 377 417 450 404 Q535 329 632 408 C713 439 767 327 855 373 Q890 383 908 414 L887 403 Q896 430 867 461 L871 438 C811 545 633 591 449 558 Q276 529 210 423 L194 432',V(346,566,'fff9d8','ffedbf','e99958'))
P('M237 396 Q257 460 367 489 L351 474 Q443 525 547 518 Q706 528 827 437 Q763 525 593 550 Q327 555 237 396','ffebbc')
L('M274 279 Q329 145 502 141','ffca62',9)
L('M642 155 Q758 169 810 258','ffba46',7)
P(head,null,13)
for(const [x,y,d] of [[280,298,-1],[312,283,-1],[792,302,1],[812,320,1],[475,184,-1],[502,173,-1],[609,186,1]]){
  E(x,y,5,13,'df671d',0,ink,-d*.63)
}
for(const [x,y] of [[318,394],[756,412]]){
  E(x,y,51,23,'ff9469',0,ink,.07)
  for(let i=-1;i<=1;i++)E(x+i*19,y,4,10,'ffcc92',0,ink,.43)
}
// Eyes, gaze and determined eyebrows
for(const [x,y,d] of [[393,328,1],[676,342,-1]]){
  E(x,y+5,54,57,'bf511f')
  E(x,y,51,55,'fff0c7',9,ink,-.16*d)
  E(x-5,y+9,44,46,V(y-28,y+46,'291a24','43212a','98452a'),5)
  E(x-8,y+9,34,37,'2b1923')
  E(x-19,y-11,14,15,white)
  E(x+5,y+1,6,6,white)
  E(x+10,y+36,10,5,'fbab56',0,ink,-.45)
}
P('M333 249 C341 218 378 203 413 223 L450 257 Q409 249 374 264 Q344 272 333 249',cream)
P('M619 264 Q675 200 722 247 C749 279 713 284 687 271 Q651 261 619 264',cream)
P('M340 208 Q372 180 418 203 Q442 215 459 216 C471 217 467 235 451 235 Q435 235 411 221 Q372 198 340 208',ink)
P('M606 224 Q626 223 650 213 Q695 193 730 226 Q694 211 656 231 Q630 244 614 243 C598 242 594 225 606 224',ink)
// One bead of sweat on the right temple
P('M788 244 C784 265 765 283 769 303 C775 333 823 330 822 299 Q821 279 788 244',V(245,324,'e6fffa','8ce4eb','429bc4'),6)
E(783,295,5,11,white,0,ink,.25)
// Muzzle, tongue and freckles
E(528,446,132,77,'e29051',0,ink,.045)
P('M393 434 C401 387 459 369 493 371 Q533 341 570 375 C654 379 686 451 635 485 Q587 514 525 477 Q460 515 413 479 Q393 460 393 434',V(369,498,'fffbe0','fff1ca'))
P('M472 466 Q502 467 526 447 Q548 471 594 467 C589 529 547 549 516 503 Q496 513 472 466',ink)
P('M511 478 Q545 467 582 475 C605 523 567 543 539 525 Q522 516 511 478',V(476,531,'ef5360','ff9190'),7)
L('M551 479 Q562 490 560 502','b9364b',5)
L('M444 455 Q477 487 526 447 Q571 485 610 457',ink,9)
L('M526 448 L528 419',ink,8)
P('M474 391 C479 363 578 364 582 396 C583 416 543 441 527 439 Q474 424 474 391',V(374,432,'633538','251823'),8)
E(509,389,19,7,'bd7970',0,ink,-.13)
E(539,387,6,4,'d89985')
for(const [x,y] of [[427,433],[451,423],[458,442],[606,432],[628,447],[602,450]])E(x,y,4,4,'c67a4a')
// Counter
box(0,809,1024,215,V(809,1024,'ffbe66','dc763c','9e4230'))
box(0,801,1024,10,ink)
box(0,814,1024,6,'ffdf89')
for(const [x,y,r] of [[112,846,169],[152,862,61],[47,971,149],[214,990,245],[942,929,127],[960,857,186],[32,904,73]])E(x,y,r,4,'b15333')
// Resting paw
P('M852 635 Q952 608 985 752 C1021 867 808 862 800 774 Q786 712 852 635',coat,10)
P('M807 762 Q859 667 956 716 Q1006 752 984 798 Q946 849 832 817',V(707,826,cream,'f2b570'),8)
L('M949 798 Q965 769 946 749',ink,7)
// Pitcher handle behind gripping paw
const handle='M180 464 C61 371 56 466 59 544 Q61 598 136 585'
L(handle,ink,43)
L(handle,'87a6aa',25)
L(handle,'e9f5df',10)
P('M-14 570 Q30 505 127 542 Q211 595 158 693 Q68 772 -14 746',coat,11)
P('M-12 530 C22 474 67 465 111 490 Q147 512 145 564 Q155 638 87 656 Q22 665 -11 634',V(481,656,'fff3cb','edab64'),10)
// Brushed steel, long reflections parallel to the pitcher axis
const steel=ramp((x,y)=>(x+.49*(y-511)-107)/244,
 ['436173','a5c5c5','fffde3','a7cbcc','6e929e','375368','849fa2','fff2bf','6f888d'])
const jug='M164 387 Q246 393 377 500 Q327 530 306 590 L273 662 Q242 716 118 645 Q56 606 80 558 L134 469 Q159 429 164 387'
P(jug,steel,12)
P('M99 568 Q108 645 266 665 Q246 699 146 654 Q90 626 84 594','345469')
L('M116 615 Q159 658 239 666','ffd994',6)
L('M114 581 L160 496','fffff2',8)
P('M154 402 C150 377 202 380 248 397 C312 422 329 463 378 498 Q371 513 324 514 C260 512 164 449 154 402','e8ece0',9)
P('M172 402 C210 391 283 425 305 455 L355 497 C277 491 203 442 172 402','466275')
P('M189 420 Q243 420 299 460 L362 499 Q260 485 189 420',white)
L('M199 456 Q244 495 309 510','fafbe3',5)
P('M38 507 C61 466 121 479 136 511 Q151 535 133 553 Q145 594 111 603 Q96 633 55 618 Q9 604 21 553 Q25 526 38 507',V(484,620,'fff9de','ffdb99'),9)
L('M133 553 Q116 536 95 544',ink,7)
L('M111 603 Q101 581 76 585',ink,7)
gleam(255,554,28,white)
gleam(280,536,10,white)
// Saucer and shadows
E(599,958,415,58,'6f2928',0,ink,0,.57)
E(596,939,390,75,V(935,1014,'87bbb4','335663'),10)
E(596,926,397,72,V(865,991,'fff9d4','add9c8','fbf1cb'),9)
E(596,926,355,55,'64999a',5,'366770')
E(596,935,302,46,'365062')
L('M269 939 Q286 954 345 960',white,8)
// Wide ceramic cup
const hook='M825 763 C1014 668 1047 872 798 881'
L(hook,ink,64)
L(hook,'7ba7a6',44)
L(hook,'ffefc8',31)
L('M867 745 Q958 722 966 771',white,10)
E(598,929,162,37,'81a8a1',10)
P('M310 744 C320 862 417 954 594 954 C767 954 871 870 880 744',R(519,735,341,224,'fffcef','fff5d4','ffd497','89aaa3'),12)
L('M343 823 C425 952 767 963 843 824','9c492b',9)
L('M361 848 C446 964 750 965 824 851','ffd665',6)
E(421,865,29,9,white,0,ink,.44)
E(463,881,9,5,white)
E(595,748,286,100,V(650,839,'fff7d5','f7c57f','fff8db'),11)
E(595,743,263,84,V(665,800,'ae6347','ffd78e'),5,'995031')
E(595,750,259,77,R(599,734,270,91,'6d2b1b','9b3e1c','d4772c','ffbf55'),5,'7f391f')
E(597,751,242,66,null,4,'f5a647')
L('M469 705 Q517 682 645 693','ffca6a',4)
L('M397 774 Q454 804 564 807','ffd478',4)
L('M653 801 Q765 796 808 764','fabc5a',5)
for(const [x,y,r] of [[393,736,5],[408,727,3],[492,793,4],[781,725,4],[793,736,2],[628,791,3],[638,787,2]])E(x,y,r,r*.7,'ffe19a')
// Foam heart and paw
P('M555 799 C524 775 450 764 465 728 C474 704 529 698 555 727 C578 695 641 702 646 730 C653 756 594 773 555 799','ffe39a',7,'db792c')
P('M555 794 C522 771 465 754 472 731 C481 709 530 705 555 734 C579 702 639 709 639 732 Q639 753 555 794',white)
P('M674 762 Q689 737 712 743 Q740 745 747 763 C752 778 727 775 713 773 Q656 784 674 762',white)
for(const [x,y,t] of [[664,735,.54],[690,723,.19],[719,721,-.13],[746,731,-.54]])E(x,y,11,14,white,0,ink,-t)
// Stream
E(440,750,38,12,null,4,'ffcd7a')
E(440,748,25,8,white)
const milk='M331 485 C415 502 415 641 443 745'
L('M378 507 C415 546 417 645 441 732','773c29',27)
L(milk,'ffe2a7',20)
L(milk,white,15)
P('M294 458 Q366 478 385 515 Q365 496 320 493',white)
P('M420 748 Q437 744 433 722 L447 722 Q451 743 466 748',white)
E(415,727,4,8,white,0,ink,-.55)
E(461,719,4,7,white,0,ink,.41)
function steam(s){
  P(s,'fffbe0',0,ink,.71)
}
steam('M706 653 C647 619 752 607 722 562 C786 597 687 626 706 653')
steam('M764 661 C728 633 784 613 766 588 C819 627 751 632 764 661')
gleam(675,621,15)
gleam(877,545,23)
gleam(906,517,10)
function bean(x,y,t){
  E(x+4,y+9,33,19,'883329',0,ink,t)
  E(x,y,31,19,V(y-20,y+20,'b9552d','552228'),6,ink,t)
  const p=path('M-26 0 C-2 -15 4 15 26 0')
  for(let i=0;i<p.length;i+=2){
    const u=p[i],v=p[i+1]
    p[i]=x+u*Math.cos(t)-v*Math.sin(t);p[i+1]=y+u*Math.sin(t)+v*Math.cos(t)
  }
  stroke(p,'381924',5)
  E(x-8,y-10,8,3,'ee9653',0,ink,t)
}
bean(102,914,-.5)
bean(161,946,.48)
bean(204,875,-.84)
// Resolve and write RGB with PNG Sub prediction.
function encode(size){
  const step=W/size, raw=Buffer.alloc((size*3+1)*size)
  let off=0
  for(let y=0;y<W;y+=step){
    raw[off++]=1
    let prev=[0,0,0]
    for(let x=0;x<W;x+=step){
      let r=0,g=0,b=0
      for(let j=y;j<y+step;j++)for(let i=x;i<x+step;i++){
        const v=pixels[j*W+i]
        r+=v>>16;g+=v>>8&255;b+=v&255
      }
      const shade=(1-.16*Math.pow(((x/W-.5)**2+(y/W-.5)**2)*2,2))/step**2
      const color=[Math.round(r*shade),Math.round(g*shade),Math.round(b*shade)]
      for(let i=0;i<3;i++)raw[off++]=color[i]-prev[i]
      prev=color
    }
  }
  const head=Buffer.alloc(13)
  head.writeUInt32BE(size);head.writeUInt32BE(size,4)
  head[8]=8;head[9]=2
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),
    chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))])
}
function chunk(type,data){
  const buf=Buffer.alloc(data.length+12)
  buf.writeUInt32BE(data.length)
  buf.write(type,4)
  data.copy(buf,8)
  let crc=0xffffffff
  for(const v of buf.subarray(4,-4)){
    crc^=v
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
  }
  buf.writeUInt32BE((~crc)>>>0,buf.length-4)
  return buf
}
const dir=process.env.OUTPUT_DIR||'/output'
mkdirSync(dir,{recursive:true})
writeFileSync(join(dir,'entry.png'),encode(1024))
