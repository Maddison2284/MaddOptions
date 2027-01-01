import { requireAdmin } from "../auth.server";

export async function loader({ request }) {
  const { admin } = await requireAdmin(request);
  const url = new URL(request.url);
  const productId = url.searchParams.get("productId") || "";

  if (!productId) return { variants: [] };

  try {
    const res = await admin.graphql(`
      #graphql
      query GetVariants($id: ID!) {
        product(id: $id) {
          title
          variants(first: 100) {
            edges {
              node {
                id
                title
                price
                sku
                availableForSale
                inventoryQuantity
              }
            }
          }
        }
      }
    `, { variables: { id: productId } });

    const json = await res.json();
    const product = json?.data?.product;
    if (!product) return { variants: [], error: "Product not found" };

    const variants = (product.variants?.edges || []).map(({ node }) => ({
      id: node.id,
      numericId: node.id.split("/").pop(),
      title: node.title,
      price: node.price,
      sku: node.sku || null,
      available: node.availableForSale,
      stock: node.inventoryQuantity,
    }));

    return { variants, productTitle: product.title };
  } catch (err) {
    return { variants: [], error: String(err) };
  }
}
