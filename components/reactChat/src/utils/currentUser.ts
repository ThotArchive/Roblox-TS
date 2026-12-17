import { userIdToNumber } from "@rbx/www-common/user";
import { getCurrentUser } from "@rbx/www-common/user/client";

export const getCurrentUserId = (): number | null => {
  const user = getCurrentUser();
  return user ? userIdToNumber(user.id) : null;
};
