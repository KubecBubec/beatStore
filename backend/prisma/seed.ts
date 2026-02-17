import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.track.upsert({
    where: { slug: "demo-track-1" },
    update: {},
    create: {
      slug: "demo-track-1",
      title: "Demo Track 1",
      priceEur: "19.99",
      currency: "EUR",
      fileUrl: "/uploads/files/demo-track.mp3",
      previewUrl: "/uploads/previews/demo-preview.mp3",
      published: true,
      metadata: { bpm: 140, key: "F#m", genre: "Trap" }
    }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
