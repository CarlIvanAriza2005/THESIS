import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAboutFormulaNote } from '../../src/config/about-formula-note.js';

test('the note flag defaults to off and only an explicit "on" enables it', () => {
  assert.equal(loadAboutFormulaNote({}), false);
  assert.equal(loadAboutFormulaNote({ ABOUT_FORMULA_NOTE: '' }), false);
  assert.equal(loadAboutFormulaNote({ ABOUT_FORMULA_NOTE: 'off' }), false);
  assert.equal(loadAboutFormulaNote({ ABOUT_FORMULA_NOTE: ' on ' }), true);
});

test('invalid note flag values fail with a clear error', () => {
  for (const bad of ['true', '1', 'yes', 'ON', 'enabled']) {
    assert.throws(() => loadAboutFormulaNote({ ABOUT_FORMULA_NOTE: bad }), /ABOUT_FORMULA_NOTE must be on or off/);
  }
});
