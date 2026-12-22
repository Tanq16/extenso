globalThis.extenso ??= {};
globalThis.extenso.modules ??= {};

const problemWith = ({ scope, source, key, extract }) => {
  if (!globalThis.extenso.match.isValid(scope.pattern)) return 'Scope must be a valid match pattern.';
  if (['localStorage', 'sessionStorage'].includes(source) && !key) return 'Storage key is required.';
  if (extract.mode === 'regex' && !extract.regex) return 'Extract regex is required.';
  for (const [label, text] of [['URL regex', scope.urlRegex], ['Extract regex', extract.mode === 'regex' && extract.regex]]) {
    try {
      new RegExp(text || '');
    } catch (error) {
      return `${label}: ${error.message}`;
    }
  }
  return null;
};

globalThis.extenso.modules.siphon = {
  label: 'Siphon',
  defaults: {
    settings: { enabled: true, rules: [] },
    state: { captures: {} },
  },
  problemWith,
};
