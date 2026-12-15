import { endpoint } from "@/lib/api";
import { submitForm } from "@/lib/forms";

export const POST = endpoint(({ body }) => submitForm(body), {
  anonymous: true,
  group: "public-forms",
  limit: 5,
  size: 65536,
});
