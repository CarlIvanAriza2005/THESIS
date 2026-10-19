BEGIN;
CREATE TABLE reserved_test_items (
 formula_key TEXT NOT NULL,
 variable_assignment JSONB NOT NULL CHECK(jsonb_typeof(variable_assignment)='object'),
 reason TEXT NOT NULL,
 PRIMARY KEY (formula_key, variable_assignment)
);
COMMIT;
