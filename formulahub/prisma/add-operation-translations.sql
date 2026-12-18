CREATE TABLE IF NOT EXISTS "OperationTranslation" (
  "operationId" TEXT NOT NULL REFERENCES "GeneratedOperation"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "locale" TEXT NOT NULL CHECK ("locale" IN ('en','fr','es')),
  "content" JSONB NOT NULL,
  PRIMARY KEY ("operationId", "locale")
);
