import type { ApiError } from '../request';

export function describeMacpError(error: ApiError): string[] {
  if (error.code !== 'M0101' || !error.fields?.length) return [error.message];

  return error.fields.map(({ field, code, params }) => {
    const key = field.replace(/^query\./, '');
    const label = key === 'page' ? 'Page' : key === 'size' ? 'Page size' : key === 'query' ? 'Query parameters' : field;
    const limit = params[1];

    switch (code) {
      case 'M0108':
        return `${label} is required.`;
      case 'M0109':
        if (typeof limit === 'number') return `${label} must be at least ${limit}.`;
        break;
      case 'M0110':
        if (typeof limit === 'number') return `${label} must be at most ${limit}.`;
        break;
      case 'M0120':
        return `${label} has an invalid format.`;
      case 'M0121':
        return `${label} contains an unsupported value.`;
      default:
        break;
    }

    return `${label}: ${error.message} (${code})`;
  });
}
