-- CreateTable
CREATE TABLE "app_states" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "state" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "app_states_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "app_states_user_id_key" ON "app_states"("user_id");

-- AddForeignKey
ALTER TABLE "app_states" ADD CONSTRAINT "app_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

