export type ReviewStatus = "pending" | "done" | "skipped";

export interface ReviewTask {
  id: string;
  priority: "高" | "中" | "低";
  area: string;
  title: string;
  verification: string;
  description: string;
  suggestion: string;
  locations: string[];
  basis?: string;
  sample?: string;
}

export interface ReviewGroup {
  name: string;
  items: ReviewTask[];
}

export interface ReviewCatalog {
  revision: string;
  issues: ReviewGroup[];
  checks: ReviewGroup[];
}

export type ReviewProgress = Partial<Record<string, ReviewStatus>>;

export interface ReviewUpdate {
  id: string;
  previous: ReviewStatus;
  status: ReviewStatus;
}
