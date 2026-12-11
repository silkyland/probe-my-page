const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../scripts/probe.js'), 'utf8');

class FakeElement {
  constructor(tagName, className = '') {
    this.tagName = tagName.toUpperCase();
    this.className = className;
    this.children = [];
    this.clickCount = 0;
    this.events = [];
  }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  matches(selector) {
    return selector.split(',').some((part) => this.matchesOne(part.trim()));
  }

  matchesOne(selector) {
    if (selector.startsWith('.')) return this.className.split(/\s+/).includes(selector.slice(1));
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    return this.tagName.toLowerCase() === selector.toLowerCase();
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  querySelectorAll(selector) {
    const found = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) found.push(child);
        walk(child);
      }
    };
    walk(this);
    return found;
  }

  click() {
    this.clickCount += 1;
  }

  dispatchEvent(event) {
    this.events.push(event.type);
    return true;
  }

  getBoundingClientRect() {
    return { left: 0, top: 0, width: 100, height: 50 };
  }

  getAnimations() {
    return [];
  }
}

class FakeDocument extends FakeElement {
  constructor() {
    super('#document');
    this.queries = [];
    this.styleSheets = [];
  }

  querySelector(selector) {
    this.queries.push(selector);
    return super.querySelector(selector);
  }

  querySelectorAll(selector) {
    this.queries.push(selector);
    return super.querySelectorAll(selector);
  }
}

class FakeMouseEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.bubbles = Boolean(options.bubbles);
  }
}

function element(tagName, className) {
  return new FakeElement(tagName, className);
}

function loadProbe(document) {
  const context = {
    window: {},
    document,
    innerWidth: 1024,
    getComputedStyle: () => ({}),
    requestAnimationFrame: (callback) => callback(),
    performance,
    MouseEvent: FakeMouseEvent,
    setTimeout: (callback) => callback(),
    fetch: async () => ({ text: async () => 'ok' }),
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return context.window.__P;
}

function missingRootFixture() {
  const document = new FakeDocument();
  const outsideDot = document.appendChild(element('button', 'dot'));
  const outsideImage = document.appendChild(element('img', 'outside-image'));
  const probe = loadProbe(document);
  probe.adapters.missing = {
    root: '.missing-root',
    item: '.slide',
    active: '.active',
    dot: '.dot',
    hoverTarget: '.hover-target',
  };
  return { document, outsideDot, outsideImage, probe };
}

function assertMissingRoot(result) {
  assert.equal(result.error, 'root not found: .missing-root');
  assert.deepEqual(Object.keys(result), ['error']);
}

function documentDidNotProbeScopedSelectors(document) {
  for (const selector of ['.dot', '.slide', 'img', '.hover-target']) {
    assert.equal(document.queries.includes(selector), false, `document was queried for ${selector}`);
  }
}

test('perItem reports a missing root and never clicks triggers outside it', async () => {
  const { document, outsideDot, probe } = missingRootFixture();

  const result = await probe.perItem('missing', 'dot', 0);

  assertMissingRoot(result);
  assert.equal(outsideDot.clickCount, 0);
  documentDidNotProbeScopedSelectors(document);
});

for (const [method, args] of [
  ['snapshot', ['missing']],
  ['motion', ['missing']],
  ['watch', ['missing', 1, 1]],
  ['resources', ['missing']],
]) {
  test(`${method} reports a missing root without widening queries to the document`, async () => {
    const { document, probe } = missingRootFixture();

    const result = await probe[method](...args);

    assertMissingRoot(result);
    documentDidNotProbeScopedSelectors(document);
  });
}

test('hover is a no-op when the root is missing', () => {
  const { document, probe } = missingRootFixture();

  const result = probe.hover('missing', true);

  assert.equal(result, undefined);
  documentDidNotProbeScopedSelectors(document);
});

test('perItem still clicks only triggers inside an existing root', async () => {
  const document = new FakeDocument();
  const outsideDot = document.appendChild(element('button', 'dot'));
  const root = document.appendChild(element('section', 'component'));
  const insideDot = root.appendChild(element('button', 'dot'));
  root.appendChild(element('div', 'slide active'));
  const probe = loadProbe(document);
  probe.adapters.demo = { root: '.component', item: '.slide', active: '.active', dot: '.dot' };

  const result = await probe.perItem('demo', 'dot', 0);

  assert.equal(result.length, 1);
  assert.equal(insideDot.clickCount, 1);
  assert.equal(outsideDot.clickCount, 0);
});
