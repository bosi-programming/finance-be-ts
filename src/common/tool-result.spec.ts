import { DomainError } from './domain-error';
import { runTool, toolUserId, type ToolRequestContext } from './tool-result';

function contextOf(request: unknown): ToolRequestContext {
  return {
    getRawRequest: <T>() => request as T | undefined,
  };
}

describe('runTool', () => {
  it('wraps a resolved value as JSON text with no isError key', async () => {
    const result = await runTool(() => Promise.resolve({ a: 1, b: 'two' }));

    expect(result).toStrictEqual({
      content: [{ type: 'text', text: '{"a":1,"b":"two"}' }],
    });
  });

  it('turns a thrown DomainError into a tool error with its message', async () => {
    const result = await runTool(() =>
      Promise.reject(new DomainError('not-found', 'Budget x not found')),
    );

    expect(result).toStrictEqual({
      content: [{ type: 'text', text: 'Budget x not found' }],
      isError: true,
    });
  });

  it('rejects with the same error when a plain Error is thrown', async () => {
    const error = new Error('database down');

    await expect(runTool(() => Promise.reject(error))).rejects.toBe(error);
  });
});

describe('toolUserId', () => {
  it('returns the userId of the raw request', () => {
    expect(toolUserId(contextOf({ userId: 7 }))).toBe(7);
  });

  it.each<[string, unknown]>([
    ['the raw request is undefined', undefined],
    ['the raw request has no userId', {}],
    ['the userId is not a number', { userId: '7' }],
  ])('throws an Error when %s', (_, request) => {
    expect(() => toolUserId(contextOf(request))).toThrow(
      new Error('MCP request has no user'),
    );
  });
});
