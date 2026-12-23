import type { TaskFeedRow } from "./database";

/** A tasks_feed row with the always-present columns narrowed to non-null. */
export type FeedTask = Omit<TaskFeedRow, "id" | "objective_id" | "owner_id" | "status" | "is_private" | "position"> & {
  id: string;
  objective_id: string;
  owner_id: string;
  status: NonNullable<TaskFeedRow["status"]>;
  is_private: boolean;
  position: number;
};
