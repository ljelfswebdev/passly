import { endpoint } from "@/lib/api";
import { authorize } from "@/lib/admin/catalogue";
import { uploadCover } from "@/lib/admin/media";
export const POST = endpoint(
  async ({ user, body }) => {
    authorize(user, "settings");
    return uploadCover(body.image, user._id);
  },
  { size: 4250000, group: "cover", limit: 10 },
);
