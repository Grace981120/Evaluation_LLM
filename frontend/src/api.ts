const BASE = "";

/**
 * 将失败响应转为可读文案；空 body 且 5xx 时提示启动后端（Vite 代理连不上 8000 也会表现为 500）。
 */
function httpErrorMessage(status: number, body: string): string {
  const trimmed = body.trim();
  if (!trimmed && (status === 500 || status === 502 || status === 503)) {
    return `无法连接 API（HTTP ${status}）。Vite 会把「连不上后端」显示成 500。请任选其一：\n1）在 frontend 目录执行 npm run dev:all（同时起 API:8000 与页面）；\n2）另开终端在 backend 目录执行：python -m uvicorn app.main:app --host 127.0.0.1 --port 8000（或 .venv/bin/python -m uvicorn …）；\n3）若 API 不在 8000，可在 frontend 建 .env.development.local 设置 VITE_PROXY_TARGET=你的地址。`;
  }
  return trimmed || `HTTP ${status}`;
}

export async function apiGet<T>(path: string): Promise<T> {
  const r = await fetch(`${BASE}${path}`);
  if (!r.ok) {
    const t = await r.text();
    throw new Error(httpErrorMessage(r.status, t));
  }
  return r.json() as Promise<T>;
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method: "POST" };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const r = await fetch(`${BASE}${path}`, init);
  if (!r.ok) {
    const t = await r.text();
    throw new Error(httpErrorMessage(r.status, t));
  }
  if (r.status === 204) return undefined as T;
  const ct = r.headers.get("content-type");
  if (ct && ct.includes("application/json")) return r.json() as Promise<T>;
  return (await r.text()) as T;
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error(httpErrorMessage(r.status, t));
  }
  return r.json() as Promise<T>;
}

/**
 * JSON PUT 请求。
 *
 * @param path API 路径
 * @param body 请求体
 * @returns 解析后的 JSON
 */
export async function apiPut<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error(httpErrorMessage(r.status, t));
  }
  return r.json() as Promise<T>;
}

export async function apiDelete(path: string): Promise<void> {
  const r = await fetch(`${BASE}${path}`, { method: "DELETE" });
  if (!r.ok) {
    const t = await r.text();
    throw new Error(httpErrorMessage(r.status, t));
  }
}

export async function uploadImport(files: FileList, conflictStrategy: string) {
  const fd = new FormData();
  fd.append("conflict_strategy", conflictStrategy);
  for (let i = 0; i < files.length; i++) fd.append("files", files[i]!);
  const r = await fetch(`${BASE}/api/import/batch`, { method: "POST", body: fd });
  if (!r.ok) {
    const t = await r.text();
    throw new Error(httpErrorMessage(r.status, t));
  }
  return r.json();
}

/** 将评测预测中的 keypoint 写入标准答案并重跑该 job */
export async function promoteKeypoint(
  predictionId: number,
  body: {
    pred_key_index: number;
    title?: string;
    evidence_text?: string;
    time_refs?: unknown[];
    replace_dimension?: boolean;
    rerun_generation?: boolean;
  },
) {
  return apiPost<{ ok: string; job_item_id: number }>(
    `/api/eval/predictions/${predictionId}/promote-keypoint`,
    body,
  );
}

/** 将 keypoint 并入已有 gold 或新建，并刷新配对 */
export async function mergeKeypointToGold(
  predictionId: number,
  body: {
    pred_key_index: number;
    target_gold_id?: number | null;
    new_title?: string;
  },
) {
  return apiPost<{ ok: string }>(`/api/eval/predictions/${predictionId}/merge-keypoint-to-gold`, body);
}

/** 用最新标准答案重算配对（不重跑生成） */
export async function refreshPredictionMatches(predictionId: number) {
  return apiPost<{ ok: string }>(`/api/eval/predictions/${predictionId}/refresh-matches`, {});
}

/** CSV 批量创建 Run（评分 / 标准答案匹配表格行等） */
export async function importEvalCsv(file: File, fields: Record<string, string>) {
  const fd = new FormData();
  fd.append("file", file);
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && v !== null) fd.append(k, String(v));
  }
  const r = await fetch(`${BASE}/api/eval/runs/import-csv`, { method: "POST", body: fd });
  if (!r.ok) {
    const t = await r.text();
    throw new Error(httpErrorMessage(r.status, t));
  }
  return r.json() as Promise<{ id: number; status: string; job_count: number }>;
}
