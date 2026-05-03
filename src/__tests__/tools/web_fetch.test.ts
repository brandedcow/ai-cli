import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { webFetchTool } from '../../tools/handlers/web_fetch.js';
import { createToolContext } from '../../tools/index.js';

const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

function makeContext() {
  return createToolContext();
}

function makeResponse(status: number, statusText: string, body: string) {
  return {
    status,
    statusText,
    ok: status >= 200 && status < 300,
    text: vi.fn().mockResolvedValue(body),
  };
}

describe('web_fetch tool', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('has correct definition name', () => {
    expect(webFetchTool.definition.name).toBe('web_fetch');
  });

  it('label returns formatted URL', () => {
    expect(webFetchTool.label!({ url: 'https://example.com' })).toBe(
      'fetch https://example.com'
    );
  });

  it('fetches URL and returns content with status', async () => {
    mockFetch.mockResolvedValue(makeResponse(200, 'OK', 'Hello world'));

    const context = makeContext();
    const result = await webFetchTool.execute(context, {
      url: 'https://example.com',
    });

    expect(result.isError).toBeFalsy();
    expect(result.content).toContain('HTTP 200 OK');
    expect(result.content).toContain('Hello world');
  });

  it('uses GET method by default', async () => {
    mockFetch.mockResolvedValue(makeResponse(200, 'OK', 'data'));

    const context = makeContext();
    await webFetchTool.execute(context, { url: 'https://example.com' });

    expect(mockFetch).toHaveBeenCalledWith(
      'https://example.com',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('supports POST method with body', async () => {
    mockFetch.mockResolvedValue(makeResponse(201, 'Created', '{}'));

    const context = makeContext();
    await webFetchTool.execute(context, {
      url: 'https://api.example.com/data',
      method: 'POST',
      body: '{"key":"value"}',
    });

    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.example.com/data',
      expect.objectContaining({ method: 'POST', body: '{"key":"value"}' })
    );
  });

  it('does not pass body for GET requests', async () => {
    mockFetch.mockResolvedValue(makeResponse(200, 'OK', 'content'));

    const context = makeContext();
    await webFetchTool.execute(context, {
      url: 'https://example.com',
      body: 'ignored',
    });

    expect(mockFetch).toHaveBeenCalledWith(
      'https://example.com',
      expect.objectContaining({ body: undefined })
    );
  });

  it('sets isError true for non-ok response', async () => {
    mockFetch.mockResolvedValue(
      makeResponse(404, 'Not Found', 'page not found')
    );

    const context = makeContext();
    const result = await webFetchTool.execute(context, {
      url: 'https://example.com/missing',
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain('HTTP 404');
  });

  it('returns error on fetch exception', async () => {
    mockFetch.mockRejectedValue(new Error('Network timeout'));

    const context = makeContext();
    const result = await webFetchTool.execute(context, {
      url: 'https://unreachable.example',
    });

    expect(result.isError).toBe(true);
    expect(result.content).toContain('Network timeout');
  });

  it('truncates large responses', async () => {
    const largeBody = 'x'.repeat(60_000);
    mockFetch.mockResolvedValue(makeResponse(200, 'OK', largeBody));

    const context = makeContext();
    const result = await webFetchTool.execute(context, {
      url: 'https://example.com',
    });

    expect(result.content).toContain('truncated');
    // Content should be shorter than the original
    expect(result.content.length).toBeLessThan(largeBody.length + 100);
  });

  it('passes custom headers to fetch', async () => {
    mockFetch.mockResolvedValue(makeResponse(200, 'OK', 'ok'));

    const context = makeContext();
    await webFetchTool.execute(context, {
      url: 'https://example.com',
      headers: { Authorization: 'Bearer token123' },
    });

    expect(mockFetch).toHaveBeenCalledWith(
      'https://example.com',
      expect.objectContaining({ headers: { Authorization: 'Bearer token123' } })
    );
  });

  it('handles non-Error throws', async () => {
    mockFetch.mockRejectedValue('string error');

    const context = makeContext();
    const result = await webFetchTool.execute(context, {
      url: 'https://example.com',
    });

    expect(result.isError).toBe(true);
    expect(result.content).toBe('string error');
  });
});
