import{f as e}from"./index-BDEBzYlV.js";var t=e(`Ellipsis`,[[`circle`,{cx:`12`,cy:`12`,r:`1`,key:`41hilf`}],[`circle`,{cx:`19`,cy:`12`,r:`1`,key:`1wjl8i`}],[`circle`,{cx:`5`,cy:`12`,r:`1`,key:`1pcz8c`}]]),n=e(`RotateCcw`,[[`path`,{d:`M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8`,key:`1357e3`}],[`path`,{d:`M3 3v5h5`,key:`1xhq8a`}]]),r=Uint8Array,i=Uint16Array,a=Int32Array,o=new r([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),s=new r([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),c=new r([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),l=function(e,t){for(var n=new i(31),r=0;r<31;++r)n[r]=t+=1<<e[r-1];for(var o=new a(n[30]),r=1;r<30;++r)for(var s=n[r];s<n[r+1];++s)o[s]=s-n[r]<<5|r;return{b:n,r:o}},u=l(o,2),d=u.b,f=u.r;d[28]=258,f[258]=28;var p=l(s,0);p.b;for(var m=p.r,h=new i(32768),g=0;g<32768;++g){var _=(g&43690)>>1|(g&21845)<<1;_=(_&52428)>>2|(_&13107)<<2,_=(_&61680)>>4|(_&3855)<<4,h[g]=((_&65280)>>8|(_&255)<<8)>>1}for(var v=(function(e,t,n){for(var r=e.length,a=0,o=new i(t);a<r;++a)e[a]&&++o[e[a]-1];var s=new i(t);for(a=1;a<t;++a)s[a]=s[a-1]+o[a-1]<<1;var c;if(n){c=new i(1<<t);var l=15-t;for(a=0;a<r;++a)if(e[a])for(var u=a<<4|e[a],d=t-e[a],f=s[e[a]-1]++<<d,p=f|(1<<d)-1;f<=p;++f)c[h[f]>>l]=u}else for(c=new i(r),a=0;a<r;++a)e[a]&&(c[a]=h[s[e[a]-1]++]>>15-e[a]);return c}),y=new r(288),g=0;g<144;++g)y[g]=8;for(var g=144;g<256;++g)y[g]=9;for(var g=256;g<280;++g)y[g]=7;for(var g=280;g<288;++g)y[g]=8;for(var b=new r(32),g=0;g<32;++g)b[g]=5;var x=v(y,9,0),S=v(b,5,0),ee=function(e){return(e+7)/8|0},C=function(e,t,n){return(t==null||t<0)&&(t=0),(n==null||n>e.length)&&(n=e.length),new r(e.subarray(t,n))},w=[`unexpected EOF`,`invalid block type`,`invalid length/literal`,`invalid distance`,`stream finished`,`no stream handler`,,`no callback`,`invalid UTF-8 data`,`extra field too long`,`date not in range 1980-2099`,`filename too long`,`stream finishing`,`invalid zip data`],T=function(e,t,n){var r=Error(t||w[e]);if(r.code=e,Error.captureStackTrace&&Error.captureStackTrace(r,T),!n)throw r;return r},E=function(e,t,n){n<<=t&7;var r=t/8|0;e[r]|=n,e[r+1]|=n>>8},D=function(e,t,n){n<<=t&7;var r=t/8|0;e[r]|=n,e[r+1]|=n>>8,e[r+2]|=n>>16},O=function(e,t){for(var n=[],a=0;a<e.length;++a)e[a]&&n.push({s:a,f:e[a]});var o=n.length,s=n.slice();if(!o)return{t:M,l:0};if(o==1){var c=new r(n[0].s+1);return c[n[0].s]=1,{t:c,l:1}}n.sort(function(e,t){return e.f-t.f}),n.push({s:-1,f:25001});var l=n[0],u=n[1],d=0,f=1,p=2;for(n[0]={s:-1,f:l.f+u.f,l,r:u};f!=o-1;)l=n[n[d].f<n[p].f?d++:p++],u=n[d!=f&&n[d].f<n[p].f?d++:p++],n[f++]={s:-1,f:l.f+u.f,l,r:u};for(var m=s[0].s,a=1;a<o;++a)s[a].s>m&&(m=s[a].s);var h=new i(m+1),g=k(n[f-1],h,0);if(g>t){var a=0,_=0,v=g-t,y=1<<v;for(s.sort(function(e,t){return h[t.s]-h[e.s]||e.f-t.f});a<o;++a){var b=s[a].s;if(h[b]>t)_+=y-(1<<g-h[b]),h[b]=t;else break}for(_>>=v;_>0;){var x=s[a].s;h[x]<t?_-=1<<t-h[x]++-1:++a}for(;a>=0&&_;--a){var S=s[a].s;h[S]==t&&(--h[S],++_)}g=t}return{t:new r(h),l:g}},k=function(e,t,n){return e.s==-1?Math.max(k(e.l,t,n+1),k(e.r,t,n+1)):t[e.s]=n},A=function(e){for(var t=e.length;t&&!e[--t];);for(var n=new i(++t),r=0,a=e[0],o=1,s=function(e){n[r++]=e},c=1;c<=t;++c)if(e[c]==a&&c!=t)++o;else{if(!a&&o>2){for(;o>138;o-=138)s(32754);o>2&&(s(o>10?o-11<<5|28690:o-3<<5|12305),o=0)}else if(o>3){for(s(a),--o;o>6;o-=6)s(8304);o>2&&(s(o-3<<5|8208),o=0)}for(;o--;)s(a);o=1,a=e[c]}return{c:n.subarray(0,r),n:t}},j=function(e,t){for(var n=0,r=0;r<t.length;++r)n+=e[r]*t[r];return n},te=function(e,t,n){var r=n.length,i=ee(t+2);e[i]=r&255,e[i+1]=r>>8,e[i+2]=e[i]^255,e[i+3]=e[i+1]^255;for(var a=0;a<r;++a)e[i+a+4]=n[a];return(i+4+r)*8},ne=function(e,t,n,r,a,l,u,d,f,p,m){E(t,m++,n),++a[256];for(var h=O(a,15),g=h.t,_=h.l,ee=O(l,15),C=ee.t,w=ee.l,T=A(g),k=T.c,ne=T.n,re=A(C),M=re.c,N=re.n,P=new i(19),F=0;F<k.length;++F)++P[k[F]&31];for(var F=0;F<M.length;++F)++P[M[F]&31];for(var I=O(P,7),L=I.t,R=I.l,z=19;z>4&&!L[c[z-1]];--z);var B=p+5<<3,V=j(a,y)+j(l,b)+u,H=j(a,g)+j(l,C)+u+14+3*z+j(P,L)+2*P[16]+3*P[17]+7*P[18];if(f>=0&&B<=V&&B<=H)return te(t,m,e.subarray(f,f+p));var U,W,G,ie;if(E(t,m,1+(H<V)),m+=2,H<V){U=v(g,_,0),W=g,G=v(C,w,0),ie=C;var ae=v(L,R,0);E(t,m,ne-257),E(t,m+5,N-1),E(t,m+10,z-4),m+=14;for(var F=0;F<z;++F)E(t,m+3*F,L[c[F]]);m+=3*z;for(var oe=[k,M],K=0;K<2;++K)for(var q=oe[K],F=0;F<q.length;++F){var J=q[F]&31;E(t,m,ae[J]),m+=L[J],J>15&&(E(t,m,q[F]>>5&127),m+=q[F]>>12)}}else U=x,W=y,G=S,ie=b;for(var F=0;F<d;++F){var Y=r[F];if(Y>255){var J=Y>>18&31;D(t,m,U[J+257]),m+=W[J+257],J>7&&(E(t,m,Y>>23&31),m+=o[J]);var X=Y&31;D(t,m,G[X]),m+=ie[X],X>3&&(D(t,m,Y>>5&8191),m+=s[X])}else D(t,m,U[Y]),m+=W[Y]}return D(t,m,U[256]),m+W[256]},re=new a([65540,131080,131088,131104,262176,1048704,1048832,2114560,2117632]),M=new r(0),N=function(e,t,n,c,l,u){var d=u.z||e.length,p=new r(c+d+5*(1+Math.ceil(d/7e3))+l),h=p.subarray(c,p.length-l),g=u.l,_=(u.r||0)&7;if(t){_&&(h[0]=u.r>>3);for(var v=re[t-1],y=v>>13,b=v&8191,x=(1<<n)-1,S=u.p||new i(32768),w=u.h||new i(x+1),T=Math.ceil(n/3),E=2*T,D=function(t){return(e[t]^e[t+1]<<T^e[t+2]<<E)&x},O=new a(25e3),k=new i(288),A=new i(32),j=0,M=0,N=u.i||0,P=0,F=u.w||0,I=0;N+2<d;++N){var L=D(N),R=N&32767,z=w[L];if(S[R]=z,w[L]=R,F<=N){var B=d-N;if((j>7e3||P>24576)&&(B>423||!g)){_=ne(e,h,0,O,k,A,M,P,I,N-I,_),P=j=M=0,I=N;for(var V=0;V<286;++V)k[V]=0;for(var V=0;V<30;++V)A[V]=0}var H=2,U=0,W=b,G=R-z&32767;if(B>2&&L==D(N-G))for(var ie=Math.min(y,B)-1,ae=Math.min(32767,N),oe=Math.min(258,B);G<=ae&&--W&&R!=z;){if(e[N+H]==e[N+H-G]){for(var K=0;K<oe&&e[N+K]==e[N+K-G];++K);if(K>H){if(H=K,U=G,K>ie)break;for(var q=Math.min(G,K-2),J=0,V=0;V<q;++V){var Y=N-G+V&32767,X=Y-S[Y]&32767;X>J&&(J=X,z=Y)}}}R=z,z=S[R],G+=R-z&32767}if(U){O[P++]=268435456|f[H]<<18|m[U];var se=f[H]&31,ce=m[U]&31;M+=o[se]+s[ce],++k[257+se],++A[ce],F=N+H,++j}else O[P++]=e[N],++k[e[N]]}}for(N=Math.max(N,F);N<d;++N)O[P++]=e[N],++k[e[N]];_=ne(e,h,g,O,k,A,M,P,I,N-I,_),g||(u.r=_&7|h[_/8|0]<<3,_-=7,u.h=w,u.p=S,u.i=N,u.w=F)}else{for(var N=u.w||0;N<d+g;N+=65535){var Z=N+65535;Z>=d&&(h[_/8|0]=g,Z=d),_=te(h,_+1,e.subarray(N,Z))}u.i=d}return C(p,0,c+ee(_)+l)},P=(function(){for(var e=new Int32Array(256),t=0;t<256;++t){for(var n=t,r=9;--r;)n=(n&1&&-306674912)^n>>>1;e[t]=n}return e})(),F=function(){var e=-1;return{p:function(t){for(var n=e,r=0;r<t.length;++r)n=P[n&255^t[r]]^n>>>8;e=n},d:function(){return~e}}},I=function(e,t,n,i,a){if(!a&&(a={l:1},t.dictionary)){var o=t.dictionary.subarray(-32768),s=new r(o.length+e.length);s.set(o),s.set(e,o.length),e=s,a.w=o.length}return N(e,t.level==null?6:t.level,t.mem==null?a.l?Math.ceil(Math.max(8,Math.min(13,Math.log(e.length)))*1.5):20:12+t.mem,n,i,a)},L=function(e,t){var n={};for(var r in e)n[r]=e[r];for(var r in t)n[r]=t[r];return n},R=function(e,t,n){for(;n;++t)e[t]=n,n>>>=8};function z(e,t){return I(e,t||{},0,0)}var B=function(e,t,n,i){for(var a in e){var o=e[a],s=t+a,c=i;Array.isArray(o)&&(c=L(i,o[1]),o=o[0]),ArrayBuffer.isView(o)?n[s]=[o,c]:(n[s+=`/`]=[new r(0),c],B(o,s,n,i))}},V=typeof TextEncoder<`u`&&new TextEncoder,H=typeof TextDecoder<`u`&&new TextDecoder;try{H.decode(M,{stream:!0})}catch{}function U(e,t){if(t){for(var n=new r(e.length),i=0;i<e.length;++i)n[i]=e.charCodeAt(i);return n}if(V)return V.encode(e);for(var a=e.length,o=new r(e.length+(e.length>>1)),s=0,c=function(e){o[s++]=e},i=0;i<a;++i){if(s+5>o.length){var l=new r(s+8+(a-i<<1));l.set(o),o=l}var u=e.charCodeAt(i);u<128||t?c(u):u<2048?(c(192|u>>6),c(128|u&63)):u>55295&&u<57344?(u=65536+(u&0xffc00)|e.charCodeAt(++i)&1023,c(240|u>>18),c(128|u>>12&63),c(128|u>>6&63),c(128|u&63)):(c(224|u>>12),c(128|u>>6&63),c(128|u&63))}return C(o,0,s)}var W=function(e){var t=0;if(e)for(var n in e){var r=e[n].length;r>65535&&T(9),t+=r+4}return t},G=function(e,t,n,r,i,a,o,s){var c=r.length,l=n.extra,u=s&&s.length,d=W(l);R(e,t,o==null?67324752:33639248),t+=4,o!=null&&(e[t++]=20,e[t++]=n.os),e[t]=20,t+=2,e[t++]=n.flag<<1|(a<0&&8),e[t++]=i&&8,e[t++]=n.compression&255,e[t++]=n.compression>>8;var f=new Date(n.mtime==null?Date.now():n.mtime),p=f.getFullYear()-1980;if((p<0||p>119)&&T(10),R(e,t,p<<25|f.getMonth()+1<<21|f.getDate()<<16|f.getHours()<<11|f.getMinutes()<<5|f.getSeconds()>>1),t+=4,a!=-1&&(R(e,t,n.crc),R(e,t+4,a<0?-a-2:a),R(e,t+8,n.size)),R(e,t+12,c),R(e,t+14,d),t+=16,o!=null&&(R(e,t,u),R(e,t+6,n.attrs),R(e,t+10,o),t+=14),e.set(r,t),t+=c,d)for(var m in l){var h=l[m],g=h.length;R(e,t,+m),R(e,t+2,g),e.set(h,t+4),t+=4+g}return u&&(e.set(s,t),t+=u),t},ie=function(e,t,n,r,i){R(e,t,0x6054b50),R(e,t+8,n),R(e,t+10,n),R(e,t+12,r),R(e,t+16,i)};function ae(e,t){t||={};var n={},i=[];B(e,``,n,t);var a=0,o=0;for(var s in n){var c=n[s],l=c[0],u=c[1],d=u.level==0?0:8,f=U(s),p=f.length,m=u.comment,h=m&&U(m),g=h&&h.length,_=W(u.extra);p>65535&&T(11);var v=d?z(l,u):l,y=v.length,b=F();b.p(l),i.push(L(u,{size:l.length,crc:b.d(),c:v,f,m:h,u:p!=s.length||h&&m.length!=g,o:a,compression:d})),a+=30+p+_+y,o+=76+2*(p+_)+(g||0)+y}for(var x=new r(o+22),S=a,ee=o-a,C=0;C<i.length;++C){var f=i[C];G(x,f.o,f,f.f,f.u,f.c.length);var w=30+f.f.length+W(f.extra);x.set(f.c,f.o+w),G(x,a,f,f.f,f.u,f.c.length,f.o,f.m),a+=16+w+(f.m?f.m.length:0)}return ie(x,a,i.length,ee,S),x}var oe=`# Đường đi ngắn nhất

Cho đồ thị có hướng gồm n đỉnh và m cạnh có trọng số không âm. Hãy tìm
độ dài đường đi ngắn nhất từ đỉnh s đến đỉnh t. Nếu không tồn tại đường đi,
in ra -1.

## Input
- Dòng đầu gồm n, m.
- m dòng tiếp theo gồm u, v, w, mô tả cạnh có hướng u -> v trọng số w.
- Dòng cuối gồm s, t.

## Output
In độ dài đường đi ngắn nhất, hoặc -1 nếu không thể tới t.

## Ràng buộc
1 ≤ n ≤ 100 000; 0 ≤ m ≤ 200 000; 0 ≤ w ≤ 10⁹.

Ví dụ:
\`\`\`text
5 7
1 2 4
1 3 1
3 2 2
2 5 1
3 4 5
4 5 1
2 4 1
1 5
\`\`\`

Kết quả: 4`,K=`#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n;
    cin >> n;
    vector<int> values(n);
    for (int i = 1; i <= n; ++i) {
        cin >> values[i];
    }

    int total = 0;
    for (int value : values) total += value;

    int risingPairs = 0;
    for (int i = 0; i < n - 2; ++i) {
        if (values[i] < values[i + 1]) ++risingPairs;
    }

    cout << total << ' ' << risingPairs << '\\n';
    return 0;
}`,q={language:`cpp`,code:K,statement:`Cho n số nguyên với 1 ≤ n ≤ 200 000 và |aᵢ| ≤ 10⁹. In tổng dãy và số cặp liền kề tăng nghiêm ngặt.`,failedTests:[{input:`3
1 2 3`,expected:`6 2`,actual:`Không xác định (truy cập ngoài mảng)`}],issues:[{id:`array-index`,kind:`Chỉ số mảng`,line:12,anchor:`        cin >> values[i];`,confidence:`high`,explanation:`Mảng có n phần tử nhưng vòng lặp chạy từ 1 đến n. Khi i = n, chương trình ghi vào values[n], nằm ngoài chỉ số hợp lệ 0 đến n - 1.`,reproduction:`1
7`,fix:{before:`    for (int i = 1; i <= n; ++i) {
        cin >> values[i];
    }`,after:`    for (int i = 0; i < n; ++i) {
        cin >> values[i];
    }`}},{id:`integer-overflow`,kind:`Tràn số`,line:16,anchor:`    for (int value : values) total += value;`,confidence:`medium`,explanation:`Với tối đa 200 000 phần tử, tổng có thể lớn hơn giới hạn của int 32-bit. Dùng long long cho biến tổng để giữ đủ miền giá trị.`,reproduction:`3
1000000000 1000000000 1000000000`,fix:{before:`    int total = 0;`,after:`    long long total = 0;`}},{id:`boundary-condition`,kind:`Sai thuật toán`,line:19,anchor:`    for (int i = 0; i < n - 2; ++i) {`,confidence:`low`,explanation:`Điều kiện hiện tại bỏ qua cặp cuối cùng. Nếu mục tiêu là đếm mọi cặp liền kề tăng, vòng lặp phải chạy đến i = n - 2.`,reproduction:`3
1 2 3`,fix:{before:`    for (int i = 0; i < n - 2; ++i) {`,after:`    for (int i = 0; i < n - 1; ++i) {`}}],notes:[`Kết quả và các lỗi trên là dữ liệu minh họa, không phải kết quả chạy compiler thật.`]},J=K.replace(`for (int i = 1; i <= n; ++i) {
        cin >> values[i];
    }`,`for (int i = 0; i < n; ++i) {
        cin >> values[i];
    }`).replace(`int total = 0;`,`long long total = 0;`).replace(`i < n - 2;`,`i < n - 1;`),Y={summary:`Bài toán cho đồ thị có hướng với trọng số cạnh không âm. Cần tìm tổng trọng số nhỏ nhất trên đường đi từ s tới t; nếu t không tới được thì in -1.`,constraints:[{label:`Số đỉnh`,value:`1 ≤ n ≤ 100 000`},{label:`Số cạnh`,value:`0 ≤ m ≤ 200 000`},{label:`Trọng số`,value:`0 ≤ w ≤ 10⁹`},{label:`Đồ thị`,value:`Có hướng; có thể không liên thông`}],targetComplexity:`O((n + m) log n)`,idea:[`Vét cạn mọi đường đi đơn là đúng nhưng số đường có thể tăng theo cấp số nhân.`,`Vì mọi trọng số không âm, khi lấy đỉnh có khoảng cách nhỏ nhất ra khỏi hàng đợi ưu tiên, khoảng cách đó đã tối ưu.`,`Dijkstra chỉ cập nhật các đỉnh kề khi tìm được đường đi ngắn hơn; dùng hàng đợi ưu tiên để chọn đỉnh kế tiếp.`],proof:`Gọi δ(x) là khoảng cách ngắn nhất thật sự từ s tới x. Lấy u là đỉnh chưa xét có nhãn nhỏ nhất, và x là đỉnh chưa xét đầu tiên trên một đường đi ngắn nhất tới u. Vì các trọng số không âm, ta có $d[u] \\le d[x] \\le \\delta(x) \\le \\delta(u)$. Mặt khác, mọi nhãn d[u] đều là độ dài của một đường đi nên $d[u] \\ge \\delta(u)$. Suy ra $d[u] = \\delta(u)$: khi được lấy ra khỏi hàng đợi, u đã có khoảng cách tối ưu. Lặp lại lập luận cho các đỉnh còn lại chứng minh thuật toán đúng.`,complexity:{time:`O((n + m) log n)`,memory:`O(n + m)`},code:{cpp17:`#include <bits/stdc++.h>
using namespace std;
using int64 = long long;
using GraphEdge = pair<int, int64>;
using QueueItem = pair<int64, int>;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n, m;
    cin >> n >> m;
    vector<vector<GraphEdge>> graph(n + 1);
    for (int i = 0; i < m; ++i) {
        int u, v;
        int64 w;
        cin >> u >> v >> w;
        graph[u].push_back({v, w});
    }

    int source, target;
    cin >> source >> target;
    const int64 INF = numeric_limits<int64>::max();
    vector<int64> distance(n + 1, INF);
    priority_queue<QueueItem, vector<QueueItem>, greater<QueueItem>> queue;
    distance[source] = 0;
    queue.push({0, source});

    while (!queue.empty()) {
        auto [currentDistance, u] = queue.top();
        queue.pop();
        if (currentDistance != distance[u]) continue;

        for (auto [v, weight] : graph[u]) {
            if (currentDistance <= INF - weight &&
                currentDistance + weight < distance[v]) {
                distance[v] = currentDistance + weight;
                queue.push({distance[v], v});
            }
        }
    }

    cout << (distance[target] == INF ? -1 : distance[target]) << '\\n';
}`,python:`import heapq
import sys

input = sys.stdin.readline
n, m = map(int, input().split())
graph = [[] for _ in range(n + 1)]

for _ in range(m):
    u, v, weight = map(int, input().split())
    graph[u].append((v, weight))

source, target = map(int, input().split())
infinity = 10**30
distance = [infinity] * (n + 1)
distance[source] = 0
queue = [(0, source)]

while queue:
    current_distance, u = heapq.heappop(queue)
    if current_distance != distance[u]:
        continue

    for v, weight in graph[u]:
        next_distance = current_distance + weight
        if next_distance < distance[v]:
            distance[v] = next_distance
            heapq.heappush(queue, (next_distance, v))

print(-1 if distance[target] == infinity else distance[target])`,pascal:`program ShortestPath;
type
  THeapItem = record
    Distance: Int64;
    Vertex: LongInt;
  end;
var
  N, M, U, V, I, Source, Target, HeapSize, Parent, Child: LongInt;
  Head, NextEdge, ToVertex: array of LongInt;
  Weight, Distance: array of Int64;
  Heap: array of THeapItem;
  Current, Candidate, Last: THeapItem;
  TempDistance: Int64;

procedure Push(Item: THeapItem);
var
  Index, ParentIndex: LongInt;
begin
  Inc(HeapSize);
  Index := HeapSize;
  while Index > 1 do
  begin
    ParentIndex := Index div 2;
    if Heap[ParentIndex].Distance <= Item.Distance then Break;
    Heap[Index] := Heap[ParentIndex];
    Index := ParentIndex;
  end;
  Heap[Index] := Item;
end;

function Pop: THeapItem;
var
  Index, ChildIndex: LongInt;
begin
  Pop := Heap[1];
  Last := Heap[HeapSize];
  Dec(HeapSize);
  Index := 1;
  while Index * 2 <= HeapSize do
  begin
    ChildIndex := Index * 2;
    if (ChildIndex < HeapSize) and
       (Heap[ChildIndex + 1].Distance < Heap[ChildIndex].Distance) then
      Inc(ChildIndex);
    if Last.Distance <= Heap[ChildIndex].Distance then Break;
    Heap[Index] := Heap[ChildIndex];
    Index := ChildIndex;
  end;
  if HeapSize > 0 then Heap[Index] := Last;
end;

begin
  ReadLn(N, M);
  SetLength(Head, N + 1);
  SetLength(NextEdge, M + 1);
  SetLength(ToVertex, M + 1);
  SetLength(Weight, M + 1);
  for U := 1 to N do Head[U] := 0;
  for I := 1 to M do
  begin
    ReadLn(U, V, Weight[I]);
    ToVertex[I] := V;
    NextEdge[I] := Head[U];
    Head[U] := I;
  end;
  ReadLn(Source, Target);

  SetLength(Distance, N + 1);
  SetLength(Heap, M + 2);
  for U := 1 to N do Distance[U] := High(Int64);
  Distance[Source] := 0;
  HeapSize := 0;
  Candidate.Distance := 0;
  Candidate.Vertex := Source;
  Push(Candidate);

  while HeapSize > 0 do
  begin
    Current := Pop;
    if Current.Distance <> Distance[Current.Vertex] then Continue;
    I := Head[Current.Vertex];
    while I <> 0 do
    begin
      V := ToVertex[I];
      if Current.Distance <= High(Int64) - Weight[I] then
      begin
        TempDistance := Current.Distance + Weight[I];
        if TempDistance < Distance[V] then
        begin
          Distance[V] := TempDistance;
          Candidate.Distance := TempDistance;
          Candidate.Vertex := V;
          Push(Candidate);
        end;
      end;
      I := NextEdge[I];
    end;
  end;

  if Distance[Target] = High(Int64) then WriteLn(-1)
  else WriteLn(Distance[Target]);
end.`},bruteForceCode:{cpp17:`#include <bits/stdc++.h>
using namespace std;
using int64 = long long;
using Edge = pair<int, int64>;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int n, m;
    cin >> n >> m;
    vector<vector<Edge>> graph(n + 1);
    for (int i = 0; i < m; ++i) {
        int u, v;
        int64 w;
        cin >> u >> v >> w;
        graph[u].push_back({v, w});
    }

    int source, target;
    cin >> source >> target;
    const int64 INF = numeric_limits<int64>::max();
    int64 best = INF;
    vector<bool> visited(n + 1, false);

    function<void(int, int64)> search = [&](int u, int64 cost) {
        if (u == target) {
            best = min(best, cost);
            return;
        }
        visited[u] = true;
        for (auto [v, weight] : graph[u]) {
            if (!visited[v] && cost <= best - weight) {
                search(v, cost + weight);
            }
        }
        visited[u] = false;
    };

    search(source, 0);
    cout << (best == INF ? -1 : best) << '\\n';
}`,python:`import sys

input = sys.stdin.readline
n, m = map(int, input().split())
graph = [[] for _ in range(n + 1)]

for _ in range(m):
    u, v, weight = map(int, input().split())
    graph[u].append((v, weight))

source, target = map(int, input().split())
best = float('inf')
visited = [False] * (n + 1)

def search(u, cost):
    global best
    if u == target:
        best = min(best, cost)
        return
    visited[u] = True
    for v, weight in graph[u]:
        if not visited[v] and cost + weight < best:
            search(v, cost + weight)
    visited[u] = False

search(source, 0)
print(-1 if best == float('inf') else best)`,pascal:`program ShortestPathBruteForce;
type
  TEdge = record
    ToVertex: LongInt;
    Weight: Int64;
  end;
var
  N, M, U, V, I, Source, Target: LongInt;
  Graph: array of array of TEdge;
  Visited: array of Boolean;
  Best: Int64;
  Edge: TEdge;

procedure Search(Vertex: LongInt; Cost: Int64);
var
  Index: LongInt;
begin
  if Vertex = Target then
  begin
    if Cost < Best then Best := Cost;
    Exit;
  end;
  Visited[Vertex] := True;
  for Index := 0 to High(Graph[Vertex]) do
  begin
    Edge := Graph[Vertex][Index];
    if not Visited[Edge.ToVertex] and (Cost <= Best - Edge.Weight) then
      Search(Edge.ToVertex, Cost + Edge.Weight);
  end;
  Visited[Vertex] := False;
end;

begin
  ReadLn(N, M);
  SetLength(Graph, N + 1);
  for I := 1 to M do
  begin
    ReadLn(U, V, Edge.Weight);
    Edge.ToVertex := V;
    SetLength(Graph[U], Length(Graph[U]) + 1);
    Graph[U][High(Graph[U])] := Edge;
  end;
  ReadLn(Source, Target);
  SetLength(Visited, N + 1);
  Best := High(Int64);
  Search(Source, 0);
  if Best = High(Int64) then WriteLn(-1)
  else WriteLn(Best);
end.`},examples:[{id:`sample-1`,input:`5 7
1 2 4
1 3 1
3 2 2
2 5 1
3 4 5
4 5 1
2 4 1
1 5`,expected:`4`,actual:`4`,status:`passed`},{id:`sample-2`,input:`3 3
1 2 5
2 3 2
1 3 4
1 3`,expected:`4`,actual:`4`,status:`passed`}],confidence:`high`,confidenceReasons:[`Các ví dụ trong đề đều khớp với kết quả dự kiến.`,`Lập luận dùng đúng điều kiện trọng số không âm và đã đối chiếu bằng cách vét cạn trên dữ liệu nhỏ.`,`Độ phức tạp đáp ứng giới hạn n, m đã nêu.`],bruteForceStatus:`passed`},X={...Y,examples:Y.examples.map(e=>({...e,actual:`Chưa chạy`,status:`unverified`})),confidence:`low`,confidenceReasons:[`Bản minh họa này chưa được chạy bằng compiler hoặc môi trường thực thi thật.`,`Chưa hoàn tất đối chiếu độc lập với lời giải vét cạn; kết quả ví dụ chưa được xác nhận.`],bruteForceStatus:`not-run`},se=[`Hiểu đề`,`Phân tích ràng buộc`,`Viết lời giải`,`Kiểm tra với ví dụ`,`Viết lời giải vét cạn đối chiếu`],ce=[],Z=e=>new Date(Date.now()-e*60*1e3).toISOString(),Q=[{id:`segment-tree`,name:`Truy vấn đoạn động`,tags:[`Cấu trúc dữ liệu`,`Segment tree`],difficulty:`medium`,subtaskCount:3,testCount:28,updatedAt:Z(12),status:`draft`},{id:`maze-transit`,name:`Mê cung nhiều tầng với cửa dịch chuyển và cổng kiểm soát`,tags:[`Đồ thị`,`BFS`],difficulty:`very-hard`,subtaskCount:4,testCount:32,updatedAt:Z(120),status:`running`,progress:{current:3,total:5,stage:`Validate`}},{id:`lis`,name:`Dãy con tăng dài nhất`,tags:[`QHĐ`,`Dãy con`],difficulty:`medium`,subtaskCount:3,testCount:24,updatedAt:Z(1440),status:`verified`,passedTests:24},{id:`min-cost-path`,name:`Đường đi ít tốn kém`,tags:[`Đồ thị`,`Dijkstra`],difficulty:`hard`,subtaskCount:5,testCount:40,updatedAt:Z(2880),status:`error`,errorSummary:`Không thể biên dịch lời giải mẫu.`},{id:`prime-rings`,name:`Vòng số nguyên tố`,tags:[`Quay lui`,`Số học`],difficulty:`easy`,subtaskCount:2,testCount:16,updatedAt:Z(4320),status:`draft`},{id:`range-minimum`,name:`Cập nhật và tìm giá trị nhỏ nhất`,tags:[`Cấu trúc dữ liệu`,`RMQ`],difficulty:`hard`,subtaskCount:4,testCount:36,updatedAt:Z(5760),status:`running`,progress:{current:2,total:5,stage:`Sinh test`}},{id:`grid-paths`,name:`Đếm đường đi trên lưới`,tags:[`QHĐ`,`Lưới`],difficulty:`easy`,subtaskCount:3,testCount:20,updatedAt:Z(10080),status:`verified`,passedTests:20},{id:`colored-tree`,name:`Truy vấn màu trên cây`,tags:[`Cây`,`Heavy-light`],difficulty:`very-hard`,subtaskCount:6,testCount:48,updatedAt:Z(12960),status:`error`,errorSummary:`Bộ kiểm tra phát hiện đầu vào không hợp lệ.`},{id:`interval-scheduling`,name:`Lịch hoạt động không giao nhau`,tags:[`Tham lam`,`Sắp xếp`],difficulty:`medium`,subtaskCount:2,testCount:18,updatedAt:Z(20160),status:`verified`,passedTests:18}],$=e=>new Promise(t=>window.setTimeout(t,e));function le(e,t){return new Promise((n,r)=>{if(t.aborted){r(new DOMException(`Đã dừng quá trình giải.`,`AbortError`));return}let i=window.setTimeout(()=>{t.removeEventListener(`abort`,a),n()},e),a=()=>{window.clearTimeout(i),r(new DOMException(`Đã dừng quá trình giải.`,`AbortError`))};t.addEventListener(`abort`,a,{once:!0})})}function ue(e,t){return new Promise((n,r)=>{if(t.aborted){r(new DOMException(`Đã dừng quá trình tìm lỗi.`,`AbortError`));return}let i=window.setTimeout(()=>{t.removeEventListener(`abort`,a),n()},e),a=()=>{window.clearTimeout(i),r(new DOMException(`Đã dừng quá trình tìm lỗi.`,`AbortError`))};t.addEventListener(`abort`,a,{once:!0})})}var de={async getProjects(){return await $(240),Q.map(e=>({...e,tags:[...e.tags],...e.status===`running`?{progress:{...e.progress}}:{}}))},async createProject(e){await $(120);let t={id:crypto.randomUUID(),name:e.name.trim(),tags:[...e.tags],difficulty:e.difficulty,subtaskCount:0,testCount:0,updatedAt:new Date().toISOString(),status:`draft`};return Q=[t,...Q],t},async duplicateProject(e){await $(120);let t=Q.find(t=>t.id===e);if(!t)throw Error(`Không tìm thấy dự án cần nhân bản.`);let n={id:crypto.randomUUID(),name:`${t.name} (bản sao)`,tags:[...t.tags],difficulty:t.difficulty,subtaskCount:t.subtaskCount,testCount:t.testCount,updatedAt:new Date().toISOString(),status:`draft`};return Q=[n,...Q],n},async deleteProject(e){if(await $(120),!Q.some(t=>t.id===e))throw Error(`Không tìm thấy dự án cần xóa.`);Q=Q.filter(t=>t.id!==e)},async retryProject(e){await $(180);let t=Q.find(t=>t.id===e);if(!t)throw Error(`Không tìm thấy dự án cần thử lại.`);let n={id:t.id,name:t.name,tags:[...t.tags],difficulty:t.difficulty,subtaskCount:t.subtaskCount,testCount:t.testCount,updatedAt:new Date().toISOString(),status:`running`,progress:{current:1,total:5,stage:`Phân tích`}};return Q=Q.map(t=>t.id===e?n:t),n},async exportProject(e){await $(100);let t=Q.find(t=>t.id===e);if(!t)throw Error(`Không tìm thấy dự án cần xuất.`);let n=ae({"project.json":U(JSON.stringify(t,null,2))});return new Blob([n],{type:`application/zip`})},async getSolverSample(){return await $(100),oe},async getDebuggerSample(){return await $(160),{...q,failedTests:q.failedTests.map(e=>({...e})),issues:q.issues.map(e=>({...e,fix:{...e.fix}})),notes:[...q.notes]}},async analyzeDebuggerCode(e,t){if(!e.code.trim())throw Error(`Hãy nhập code trước khi tìm lỗi.`);return await ue(760,t),e.language===`cpp`&&e.code.trim()===K.trim()?{kind:`findings`,conclusion:`Có ba vị trí cần kiểm tra: một lỗi chỉ số mảng, nguy cơ tràn số và điều kiện biên có thể bỏ sót cặp cuối.`,issues:q.issues.map(e=>({...e,fix:{...e.fix}})),notes:[...q.notes],basis:e.failedTests.some(e=>e.input.trim()||e.expected.trim()||e.actual.trim())?`provided-test-and-code`:`code-only`,isMock:!0}:e.language===`cpp`&&e.code.trim()===J.trim()?{kind:`no-clear-findings`,conclusion:`Không tìm thấy lỗi rõ ràng trong bản ví dụ đã sửa bằng các gợi ý bên trên.`,notes:[`Đây chỉ là kết quả minh họa, không chứng minh code đúng.`,`Bản demo chưa chạy compiler; hãy cung cấp test thất bại hoặc stress test để kiểm tra thêm.`]}:{kind:`unavailable`,message:`Bản demo chỉ có kết quả dựng sẵn cho ví dụ C++ đi kèm. Chưa có AI thật để phân tích code này; code của bạn vẫn được giữ nguyên.`}},async solveProblem(e,t,n){let r=e.statement.trim();if(!r)throw Error(`Hãy nhập đề bài trước khi bắt đầu.`);let i=/(?:\d+\s*(?:≤|<=|<)\s*[a-z])|(?:[a-z]\s*(?:≤|<=|<)\s*\d+)|(?:tối đa|không quá)\s+\d/i.test(r);if(r.length>6e3||!i)return await le(320,t),{kind:`clarification`,questions:r.length>6e3?[`Bạn có thể rút gọn đề hoặc gửi riêng phần giới hạn n, m và số test không?`,`Dữ liệu có trường hợp đặc biệt nào (trọng số âm, đường đi không tồn tại) cần giữ lại không?`]:[`Giới hạn tối đa của n, m và số lượng bộ test là bao nhiêu?`,`Trọng số có thể âm không, và đồ thị là có hướng hay vô hướng?`,`Khi không có đường đi tới đích, đề yêu cầu in giá trị nào?`]};let a=e.demoConfidence===`low`?X:Y;for(let e=0;e<se.length;e+=1)n({index:e,status:`active`,result:a}),await le(440,t),n({index:e,status:`complete`,result:a});return{kind:`result`,result:a}},async saveSolverSolution(e){await $(140);let t=Q.find(t=>t.id===e.projectId);if(!t)throw Error(`Không tìm thấy dự án cần lưu lời giải.`);let n={id:crypto.randomUUID(),projectId:e.projectId,statement:e.statement,language:e.language,code:e.code};return ce.push(n),{id:n.id,projectName:t.name}}};export{n,t as r,de as t};