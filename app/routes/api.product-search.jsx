import { requireAdmin } from "../auth.server";

export async function loader({ request }) {
  const { admin } = await requireAdmin(request);
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();
  const type = url.searchParams.get("type") || "product";

  try {
    if (type === "collection") {
      const res = await admin.graphql(`
        #graphql
        query SearchCollections($query: String!) {
          collections(first: 20, query: $query) {
            edges {
              node {
                id
                title
                handle
                productsCount { count }
              }
            }
          }
        }
      `, { variables: { query: q || "" } });
      const json = await res.json();
      const items = (json?.data?.collections?.edges || []).map(({ node }) => ({
        id: node.id,
        numericId: node.id.split("/").pop(),
        title: node.title,
        handle: node.handle,
        subtitle: `${node.productsCount?.count ?? "?"} products`,
      }));
      return { items };
    }

    const res = await admin.graphql(`
      #graphql
      query SearchProducts($query: String!) {
        products(first: 20, query: $query) {
          edges {
            node {
              id
              title
              handle
              status
              featuredImage { url altText }
              variants(first: 1) { edges { node { price } } }
            }
          }
        }
      }
    `, { variables: { query: q ? `title:*${q}*` : "" } });
    const json = await res.json();
    const items = (json?.data?.products?.edges || []).map(({ node }) => ({
      id: node.id,
      numericId: node.id.split("/").pop(),
      title: node.title,
      handle: node.handle,
      status: node.status,
      image: node.featuredImage?.url || null,
      price: node.variants?.edges?.[0]?.node?.price || null,
    }));
    return { items };
  } catch (err) {
    return { items: [], error: String(err) };
  }
}
