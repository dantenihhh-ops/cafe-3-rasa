import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import prisma from '../src/config/prisma.js';

type CatalogItem = {
  id: string;
  name: string;
  category: 'Makanan' | 'Minuman' | 'Camilan';
  price: number;
  image: string;
  description?: string;
};

const catalogPath = path.resolve(process.cwd(), 'prisma/menu-catalog-2026.json');
const sourceDir = process.env.MENU_IMAGE_SOURCE || 'D:/Downloads/Cafe-3-Rasa-108-menu';
const webImageDir = path.resolve(process.cwd(), '../tigarasa-web/img/menu');

async function main() {
  const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8')) as CatalogItem[];
  if (catalog.length !== 108) throw new Error(`Katalog harus berisi 108 item, ditemukan ${catalog.length}`);

  await fs.mkdir(webImageDir, { recursive: true });
  const categories = new Map<string, string>();
  for (const name of ['Makanan', 'Minuman', 'Camilan']) {
    const category = await prisma.category.findUnique({ where: { name } });
    if (!category) throw new Error(`Kategori ${name} belum ada; jalankan seed dasar terlebih dahulu`);
    categories.set(name, category.id);
  }

  let copied = 0;
  for (const item of catalog) {
    const source = path.join(sourceDir, item.image);
    const destination = path.join(webImageDir, item.image);
    await fs.copyFile(source, destination);
    copied += 1;
    await prisma.menuItem.upsert({
      where: { id: item.id },
      update: {
        name: item.name,
        categoryId: categories.get(item.category)!,
        price: BigInt(item.price),
        image: `img/menu/${item.image}`,
        description: item.description ?? 'Dari MENU UPDATE AGUST 2026.',
        isAvailable: true,
        filters: [],
      },
      create: {
        id: item.id,
        name: item.name,
        categoryId: categories.get(item.category)!,
        price: BigInt(item.price),
        image: `img/menu/${item.image}`,
        description: item.description ?? 'Dari MENU UPDATE AGUST 2026.',
        isAvailable: true,
        filters: [],
      },
    });
  }
  console.log(`[Menu import] ${catalog.length} menu di-upsert, ${copied} gambar disalin ke ${webImageDir}`);
}

main().catch((error) => {
  console.error('[Menu import] Gagal:', error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
