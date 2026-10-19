import {parseFormula} from '../domain/logic/formula-parser.js';
export async function isReservedTestItem(client, exercise) {
 const key=JSON.stringify(parseFormula(exercise.formula));
 const {rows}=await client.query('SELECT 1 FROM reserved_test_items WHERE formula_key=$1 AND variable_assignment=$2::jsonb',
  [key,JSON.stringify(exercise.variableAssignment)]);
 return rows.length>0;
}
