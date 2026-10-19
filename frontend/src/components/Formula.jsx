import katex from 'katex';
import 'katex/dist/katex.min.css';
export default function Formula({tex}) {return <span dangerouslySetInnerHTML={{__html:katex.renderToString(tex,{throwOnError:false,trust:false})}}/>;}