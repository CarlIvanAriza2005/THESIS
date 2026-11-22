import {parseFormula} from '../domain/logic/formula-parser.js';
import {formatFormula} from '../domain/logic/formula.js';
import {reservationKey, variablesOf} from '../domain/logic/reservation-identity.js';
// Reserved items as { formula, variableAssignment } for generation-time duplicate checks.
export async function listReservedTestItems(client) {
 const {rows}=await client.query('SELECT formula_key, variable_assignment FROM reserved_test_items');
 return rows.map(row=>({formula:formatFormula(JSON.parse(row.formula_key)),variableAssignment:row.variable_assignment}));
}
// Reservation identities (see reservation-identity.js), loaded once per check or
// listing. A reserved row that can't be keyed throws: fail closed, never skip.
export async function loadReservations(client) {
 const {rows}=await client.query('SELECT formula_key, variable_assignment FROM reserved_test_items');
 const keys=new Set(),variableCounts=new Set();
 for(const row of rows){
  const ast=JSON.parse(row.formula_key);
  keys.add(reservationKey(ast,row.variable_assignment));
  variableCounts.add(variablesOf(ast).length);
 }
 return {keys,variableCounts};
}
// Matching needs a one-to-one renaming, so a different variable count can't match.
export function matchesReservation(reservations, exercise) {
 const ast=parseFormula(exercise.formula);
 if(!reservations.variableCounts.has(variablesOf(ast).length))return false;
 return reservations.keys.has(reservationKey(ast,exercise.variableAssignment));
}
export async function isReservedTestItem(client, exercise) {
 return matchesReservation(await loadReservations(client),exercise);
}
