import { test } from 'node:test';
import assert from 'node:assert';
import { evaluateIssue } from '../src/rules.mjs';

test('CI workflow file: reject', () => {
  const issue = { file: '.github/workflows/main.yml', rule: 'any' };
  assert.strictEqual(evaluateIssue(issue).verdict, 'reject');
});

test('dynamic code execution: reject', () => {
  const issue = { rule: 'javascript:S1523', file: 'a.js' };
  assert.strictEqual(evaluateIssue(issue).verdict, 'reject');
});

test('Web:S5725: reject', () => {
  const issue = { rule: 'Web:S5725', file: 'a.js' };
  assert.strictEqual(evaluateIssue(issue).verdict, 'reject');
});

test('test fixture: reject', () => {
  const issue = { rule: 'javascript:S905', file: 'test/_files/data.json' };
  assert.strictEqual(evaluateIssue(issue).verdict, 'reject');
});

test('safe rules', () => {
  ['Web:S5254', 'Web:PageWithoutTitleCheck'].forEach(rule => {
    const issue = { rule, file: 'a.js' };
    assert.strictEqual(evaluateIssue(issue).verdict, 'safe');
  });
});

test('javascript:S7773 in .github/ should be rejected', () => {
  const issue = { rule: 'javascript:S7773', file: '.github/workflows/main.yml' };
  assert.strictEqual(evaluateIssue(issue).verdict, 'reject');
});

test('default: careful', () => {
  const issue = { rule: 'unknown', file: 'a.js' };
  assert.strictEqual(evaluateIssue(issue).verdict, 'careful');
});
