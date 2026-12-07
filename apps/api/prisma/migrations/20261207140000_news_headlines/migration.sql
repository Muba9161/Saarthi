-- Industry headlines for each account's home page, read from publishers' RSS
-- feeds. Headline, link and date only.

CREATE TABLE "news_headlines" (
    "id" UUID NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "language" VARCHAR(5) NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sortAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "news_headlines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "news_headlines_sourceKey_url_key" ON "news_headlines"("sourceKey", "url");
CREATE INDEX "news_headlines_sourceKey_sortAt_idx" ON "news_headlines"("sourceKey", "sortAt");
CREATE INDEX "news_headlines_sortAt_idx" ON "news_headlines"("sortAt");
