// Redirects imports of app/shopify.server(.js) to the test stub.
export async function resolve(specifier, context, nextResolve) {
  if (/(^|\/|\.\.\/)shopify\.server(\.js)?$/.test(specifier) && !specifier.includes("mocks")) {
    return { url: new URL("./mocks/shopify.server.js", import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
