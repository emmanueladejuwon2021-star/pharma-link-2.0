export async function parseJsonResponse(res, fallbackMessage = 'Something went wrong. Please try again.') {
  const contentType = res.headers?.get?.('content-type') || '';
  if (contentType && !contentType.includes('application/json')) {
    throw new Error(
      res.status >= 500
        ? 'The server is currently unavailable. Please try again shortly.'
        : 'Unable to reach the server. Please check your connection and try again.'
    );
  }
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('Unable to read the server response. Please try again.');
  }
  if (!res.ok) {
    throw new Error(data?.message || fallbackMessage);
  }
  return data;
}
