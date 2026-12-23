export async function getFeeTypes(db) {
  return (await db.query('SELECT id,name FROM expense_types ORDER BY position,id')).rows
}

export async function getCatalog(db) {
  const { rows: products } = await db.query(`
    SELECT p.id, p.name, ARRAY(SELECT market FROM listings
        WHERE product=p.id ORDER BY market COLLATE "C") AS markets
    FROM products p ORDER BY p.id`)
  const { rows: markets } = await db.query('SELECT id,name FROM markets ORDER BY id')
  return { products, markets, feeTypes: await getFeeTypes(db) }
}
