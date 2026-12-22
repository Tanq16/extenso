import '../../lib/storage.js';
import '../../lib/messages.js';
import './module.js';
import { h, icon, setStatus } from '../../ui/dom.js';
import { moduleCard } from '../../ui/modules.js';

const { storage, messages, modules } = globalThis.extenso;
const { payloads } = modules.relay;
const METHODS = ['POST', 'PUT', 'PATCH'];

const parseHeaders = (text) => {
  const headers = {};
  for (const line of text.split('\n').map((entry) => entry.trim()).filter(Boolean)) {
    const split = line.indexOf(':');
    const key = line.slice(0, split).trim();
    if (split < 1 || !key) throw new Error(`Headers need the form "Name: value": ${line}`);
    headers[key] = line.slice(split + 1).trim();
  }
  return headers;
};

const options = (values, labels = {}) => values.map((value) => h('option', { value }, labels[value] ?? value));

export async function render(container) {
  let { targets } = await storage.getSettings('relay');
  const status = h('p', { className: 'status' });
  const formStatus = h('p', { className: 'status' });
  const list = h('ul', { className: 'list' });
  const empty = h('p', { className: 'empty' }, 'No targets yet.');
  const title = h('h2', { className: 'grow' });
  const name = h('input', { type: 'text', required: true, placeholder: 'Local summarizer' });
  const url = h('input', { type: 'text', required: true, spellcheck: false, placeholder: 'http://127.0.0.1:8080/ingest' });
  const method = h('select', {}, options(METHODS));
  const payload = h('select', {}, options(Object.keys(payloads), payloads));
  const headers = h('textarea', { className: 'code', spellcheck: false, placeholder: 'Authorization: Bearer token' });
  let editing = null;

  const persist = async (next, message) => {
    try {
      await storage.updateSettings('relay', { targets: next });
      targets = next;
      setStatus(status, message, 'success');
    } catch (error) {
      setStatus(status, error.message, 'error');
    }
    draw();
  };

  const test = async (target, button, output) => {
    button.disabled = true;
    setStatus(output, `Testing ${target.name || target.url}...`, 'info');
    try {
      const code = await messages.send('relay', 'test', { target });
      setStatus(output, `${target.url} answered ${code}.`, 'success');
    } catch (error) {
      setStatus(output, error.message, 'error');
    } finally {
      button.disabled = false;
    }
  };

  const toggle = (checked, onchange) => {
    const input = h('input', { type: 'checkbox', className: 'toggle', checked, onchange: () => onchange(input.checked) });
    return input;
  };

  const open = (target) => {
    editing = target?.id ?? null;
    title.textContent = target ? 'Edit target' : 'New target';
    name.value = target?.name ?? '';
    url.value = target?.url ?? '';
    method.value = target?.method ?? 'POST';
    payload.value = target?.payload ?? 'page';
    headers.value = Object.entries(target?.headers ?? {}).map(([key, value]) => `${key}: ${value}`).join('\n');
    setStatus(formStatus, '');
    form.hidden = false;
    name.focus();
  };

  const close = () => {
    editing = null;
    form.hidden = true;
  };

  const read = () => {
    const target = {
      name: name.value.trim(),
      url: url.value.trim(),
      method: method.value,
      payload: payload.value,
      headers: parseHeaders(headers.value),
    };
    if (!['http:', 'https:'].includes(URL.parse(target.url)?.protocol)) throw new Error('The URL must start with http:// or https://.');
    return target;
  };

  const save = (event) => {
    event.preventDefault();
    let target;
    try {
      target = read();
    } catch (error) {
      setStatus(formStatus, error.message, 'error');
      return;
    }
    const next = editing
      ? targets.map((other) => (other.id === editing ? { ...other, ...target } : other))
      : [...targets, { id: crypto.randomUUID(), enabled: true, ...target }];
    close();
    persist(next, `Saved ${target.name}.`);
  };

  const testButton = h('button', {
    type: 'button',
    className: 'small',
    onclick: () => {
      try {
        test(read(), testButton, formStatus);
      } catch (error) {
        setStatus(formStatus, error.message, 'error');
      }
    },
  }, icon('flask-conical'), 'Test');

  const form = h('form', { className: 'card', hidden: true, onsubmit: save },
    h('div', { className: 'row' },
      title,
      testButton,
      h('button', { type: 'button', className: 'small', onclick: close }, icon('x'), 'Cancel'),
      h('button', { type: 'submit', className: 'small primary' }, icon('check'), 'Save'),
    ),
    h('label', { className: 'field' }, 'Name', name),
    h('label', { className: 'field' }, 'URL', url),
    h('label', { className: 'field' }, 'Method', method),
    h('label', { className: 'field' }, 'Sends', payload),
    h('label', { className: 'field' }, 'Headers, one "Name: value" per line', headers),
    formStatus,
  );

  const draw = () => {
    if (editing && !targets.some(({ id }) => id === editing)) close();
    list.replaceChildren(...targets.map((target) => {
      const button = h('button', { type: 'button', className: 'small', onclick: () => test(target, button, status) }, icon('flask-conical'), 'Test');
      return h('li', {},
        toggle(target.enabled, (checked) => {
          persist(targets.map((other) => (other.id === target.id ? { ...other, enabled: checked } : other)), `${target.name} ${checked ? 'on' : 'off'}.`);
        }),
        h('span', {}, target.name),
        h('span', { className: 'muted mono grow truncate' }, `${target.method} ${target.url}`),
        h('span', { className: 'badge' }, payloads[target.payload]),
        button,
        h('button', { type: 'button', className: 'small', onclick: () => open(target) }, icon('pencil'), 'Edit'),
        h('button', {
          type: 'button',
          className: 'small danger',
          onclick: () => persist(targets.filter(({ id }) => id !== target.id), `Deleted ${target.name}.`),
        }, icon('trash-2'), 'Delete'),
      );
    }));
    list.hidden = !targets.length;
    empty.hidden = !!targets.length;
  };

  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local' || !Object.hasOwn(changes, storage.settingsKey('relay'))) return;
    try {
      ({ targets } = await storage.getSettings('relay'));
      draw();
    } catch (error) {
      setStatus(status, error.message, 'error');
    }
  });

  container.append(
    await moduleCard('relay'),
    h('section', { className: 'card' },
      h('div', { className: 'row' },
        h('h2', { className: 'grow' }, 'Targets'),
        h('button', { type: 'button', className: 'small primary', onclick: () => open(null) }, icon('plus'), 'Add target'),
      ),
      list,
      empty,
      status,
    ),
    form,
  );
  draw();
}
