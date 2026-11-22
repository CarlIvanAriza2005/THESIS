import test from 'node:test';
import assert from 'node:assert/strict';
import { reservationKey } from '../../src/domain/logic/reservation-identity.js';

const same = (a, b) => assert.equal(reservationKey(...a), reservationKey(...b), `${a[0]} vs ${b[0]}`);
const differ = (a, b) => assert.notEqual(reservationKey(...a), reservationKey(...b), `${a[0]} vs ${b[0]}`);

test('notation, parentheses, and variable renaming do not change identity', () => {
  same(['¬(p→q)', { p: true, q: true }], ['!(p -> q)', { p: true, q: true }]);
  same(['¬(p→q)', { p: true, q: true }], ['¬(a→b)', { a: true, b: true }]);   // the audited renamed copy
  same(['(p ∧ ¬q)', { p: true, q: false }], ['x & !y', { x: true, y: false }]);
});

test('operand order of commutative connectives does not change identity', () => {
  same(['p∧q', { p: true, q: false }], ['q∧p', { p: true, q: false }]);
  same(['p∧q', { p: true, q: false }], ['p∧q', { p: false, q: true }]);         // mirror: rename p<->q, then swap
  same(['¬(p∨q)', { p: true, q: false }], ['¬(q∨p)', { p: true, q: false }]);
  same(['¬p↔q', { p: true, q: false }], ['q↔¬p', { p: true, q: false }]);
  same(['p∧¬q', { p: true, q: true }], ['¬b∧a', { a: true, b: true }]);
});

test('implication is not commutative, and different tasks stay distinct', () => {
  differ(['p→q', { p: true, q: false }], ['q→p', { p: true, q: false }]);
  differ(['p→q', { p: true, q: false }], ['p→q', { p: false, q: true }]);
  differ(['p∧q', { p: true, q: true }], ['p∧q', { p: true, q: false }]);
  differ(['p∧p', { p: true }], ['p∧q', { p: true, q: true }]);
  differ(['p∧¬q', { p: true, q: false }], ['¬p∧q', { p: true, q: false }]);   // T∧¬F vs ¬T∧F
});

test('different template structures can still be the same reserved task', () => {
  // p∧¬q {T,T} renamed (p<->q) and commuted is ¬p∧q {T,T}: both are "T ∧ ¬T".
  same(['p∧¬q', { p: true, q: true }], ['¬p∧q', { p: true, q: true }]);
  same(['p∧¬q', { p: true, q: false }], ['¬p∧q', { p: false, q: true }]);
});

test('documented limits: regrouping and logical equivalence are not treated as copies', () => {
  differ(['(p∧q)∧r', { p: true, q: true, r: false }], ['p∧(q∧r)', { p: true, q: true, r: false }]);
  differ(['p→q', { p: true, q: false }], ['¬p∨q', { p: true, q: false }]);
  differ(['¬(p∨q)', { p: true, q: false }], ['¬p∧¬q', { p: true, q: false }]);
});

test('identity is deterministic and rejects incomplete or oversized input', () => {
  assert.equal(reservationKey('p↔(q∨r)', { p: true, q: false, r: true }), reservationKey('p↔(q∨r)', { r: true, q: false, p: true }));
  for (const bad of [{ p: true }, { p: true, q: 'no' }, { p: true, q: false, r: true }, null]) {
    assert.throws(() => reservationKey('p∧q', bad), TypeError);
  }
  const seven = 'a∧b∧c∧d∧e∧f∧g';
  assert.throws(() => reservationKey(seven, Object.fromEntries([...'abcdefg'].map(v => [v, true]))), /Too many variables/);
});
