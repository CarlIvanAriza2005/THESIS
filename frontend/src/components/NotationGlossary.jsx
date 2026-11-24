import SymbolGlossary from './SymbolGlossary.jsx';
import {useLessonCards} from './LessonCards.jsx';

// Practice glossary: the safe symbol table plus each operation's meaning. The meanings state
// truth rules, so they come from the server's lesson cards (GET /exercises/lessons, behind the
// practice lock), never from the frontend bundle.
export default function NotationGlossary(){
  const cards=useLessonCards();
  return <SymbolGlossary meanings={cards?.map(c=>({operation:c.operation,meaning:c.meaning}))??null}/>;
}
