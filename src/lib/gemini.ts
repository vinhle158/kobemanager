import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { isGeminiConfigured } from "@/lib/demo-store";
import type { AttendanceStatus } from "@/types/database";

export type AiIntentType =
  | "attendance_log"
  | "inventory_in"
  | "inventory_audit"
  | "revenue_create"
  | "query_report";

export type QueryReportTopic = "revenue" | "inventory" | "attendance";

export interface InventoryInPayload {
  item_id: string;
  item_name: string;
  quantity: number;
  unit_used: string;
  is_pack: boolean;
  pack_quantity: number;
  total_base_units: number;
  base_unit: string;
  note?: string;
}

export interface InventoryAuditPayload {
  item_id: string;
  item_name: string;
  actual_stock: number;
  current_stock: number;
  base_unit: string;
  note?: string;
}

export interface RevenueCreatePayload {
  report_date: string;
  shift_name: string;
  pc_revenue: number;
  service_revenue: number;
  other_revenue: number;
  cash_amount: number;
  transfer_amount: number;
  expense_amount: number;
  expense_note?: string;
  actual_cash_counted?: number | null;
  note?: string;
}

export interface AttendanceLogPayload {
  user_id: string;
  user_name: string;
  work_date: string;
  shift_name: string;
  status: AttendanceStatus;
  late_minutes: number;
  check_in_hm?: string;
  check_out_hm?: string;
  hours_worked?: number;
  note?: string;
}

export interface QueryReportPayload {
  query_types: QueryReportTopic[];
  date?: string;
  item_name?: string;
  question: string;
}

export interface ParsedAiAction {
  intent: AiIntentType;
  summary: string;
  inventory_in?: InventoryInPayload;
  inventory_audit?: InventoryAuditPayload;
  revenue_create?: RevenueCreatePayload;
  attendance_log?: AttendanceLogPayload;
  query_report?: QueryReportPayload;
}

export interface ClarificationOption {
  label: string;
  resolved_prompt: string;
}

export interface GeminiAnalysisResult {
  assistant_message: string;
  needs_clarification: boolean;
  clarification_question?: string;
  clarification_options?: ClarificationOption[];
  actions: ParsedAiAction[];
}

export interface DynamicContext {
  userName: string;
  currentDate: string;
  currentShift: string;
  users: Array<{
    id: string;
    name: string;
  }>;
  inventoryItems: Array<{
    id: string;
    name: string;
    aliases: string[];
    unit: string;
    pack_unit: string | null;
    pack_quantity: number;
    current_stock: number;
    min_threshold: number;
  }>;
}

const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    assistant_message: {
      type: Type.STRING,
      description:
        "Phản hồi ngắn gọn, tự nhiên bằng tiếng Việt gửi cho người dùng.",
    },
    needs_clarification: {
      type: Type.BOOLEAN,
      description:
        "True nếu câu lệnh bị mơ hồ, thiếu thông tin hoặc trùng nhiều mặt hàng/nhân viên cần hỏi lại.",
    },
    clarification_question: {
      type: Type.STRING,
      description: "Câu hỏi làm rõ ngắn gọn khi needs_clarification = true.",
    },
    clarification_options: {
      type: Type.ARRAY,
      description:
        "Danh sách các lựa chọn gợi ý nhanh để người dùng bấm chọn khi needs_clarification = true.",
      items: {
        type: Type.OBJECT,
        properties: {
          label: { type: Type.STRING },
          resolved_prompt: { type: Type.STRING },
        },
        required: ["label", "resolved_prompt"],
      },
    },
    actions: {
      type: Type.ARRAY,
      description:
        "Danh sách các hành động đã bóc tách. Rỗng nếu needs_clarification = true.",
      items: {
        type: Type.OBJECT,
        properties: {
          intent: {
            type: Type.STRING,
            enum: [
              "attendance_log",
              "inventory_in",
              "inventory_audit",
              "revenue_create",
              "query_report",
            ],
          },
          summary: {
            type: Type.STRING,
            description: "Tóm tắt 1 dòng tiếng Việt cho hành động này.",
          },
          inventory_in: {
            type: Type.OBJECT,
            properties: {
              item_id: { type: Type.STRING },
              item_name: { type: Type.STRING },
              quantity: { type: Type.INTEGER },
              unit_used: { type: Type.STRING },
              is_pack: { type: Type.BOOLEAN },
              pack_quantity: { type: Type.INTEGER },
              total_base_units: { type: Type.INTEGER },
              base_unit: { type: Type.STRING },
              note: { type: Type.STRING },
            },
            required: [
              "item_id",
              "item_name",
              "quantity",
              "unit_used",
              "is_pack",
              "pack_quantity",
              "total_base_units",
              "base_unit",
            ],
          },
          inventory_audit: {
            type: Type.OBJECT,
            properties: {
              item_id: { type: Type.STRING },
              item_name: { type: Type.STRING },
              actual_stock: { type: Type.INTEGER },
              current_stock: { type: Type.INTEGER },
              base_unit: { type: Type.STRING },
              note: { type: Type.STRING },
            },
            required: [
              "item_id",
              "item_name",
              "actual_stock",
              "current_stock",
              "base_unit",
            ],
          },
          revenue_create: {
            type: Type.OBJECT,
            properties: {
              report_date: { type: Type.STRING },
              shift_name: { type: Type.STRING },
              pc_revenue: { type: Type.NUMBER },
              service_revenue: { type: Type.NUMBER },
              other_revenue: { type: Type.NUMBER },
              cash_amount: { type: Type.NUMBER },
              transfer_amount: { type: Type.NUMBER },
              expense_amount: { type: Type.NUMBER },
              expense_note: { type: Type.STRING },
              actual_cash_counted: { type: Type.NUMBER, nullable: true },
              note: { type: Type.STRING },
            },
            required: [
              "report_date",
              "shift_name",
              "pc_revenue",
              "service_revenue",
              "other_revenue",
              "cash_amount",
              "transfer_amount",
              "expense_amount",
            ],
          },
          attendance_log: {
            type: Type.OBJECT,
            properties: {
              user_id: { type: Type.STRING },
              user_name: { type: Type.STRING },
              work_date: { type: Type.STRING },
              shift_name: { type: Type.STRING },
              status: {
                type: Type.STRING,
                enum: [
                  "present",
                  "late",
                  "excused_leave",
                  "unexcused_leave",
                ],
              },
              late_minutes: { type: Type.INTEGER },
              check_in_hm: { type: Type.STRING },
              check_out_hm: { type: Type.STRING },
              hours_worked: { type: Type.NUMBER },
              note: { type: Type.STRING },
            },
            required: [
              "user_id",
              "user_name",
              "work_date",
              "shift_name",
              "status",
              "late_minutes",
            ],
          },
          query_report: {
            type: Type.OBJECT,
            properties: {
              query_types: {
                type: Type.ARRAY,
                items: {
                  type: Type.STRING,
                  enum: ["revenue", "inventory", "attendance"],
                },
              },
              date: { type: Type.STRING },
              item_name: { type: Type.STRING },
              question: { type: Type.STRING },
            },
            required: ["query_types", "question"],
          },
        },
        required: ["intent", "summary"],
      },
    },
  },
  required: ["assistant_message", "needs_clarification", "actions"],
};

function buildSystemInstruction(ctx: DynamicContext): string {
  return `Bạn là Trợ lý AI vận hành cho phòng net KOBE MANAGER.
Nhiệm vụ của bạn là phân tích câu chat (hoặc hình ảnh hóa đơn) bằng tiếng Việt thành JSON có cấu trúc chính xác để hiển thị Thẻ Xác Nhận cho người dùng kiểm tra trước khi lưu.

NGỮ CẢNH HIỆN TẠI:
- Người dùng: ${ctx.userName}
- Ngày hôm nay: ${ctx.currentDate}
- Ca hiện tại mặc định: ${ctx.currentShift}

DANH SÁCH NHÂN VIÊN (users):
${JSON.stringify(ctx.users)}

DANH SÁCH KHO NƯỚC & ĐỒ ĂN (inventory_items):
${JSON.stringify(ctx.inventoryItems)}

QUY TẮC BẮT BUỘC:
1. Hỗ trợ ĐA HÀNH ĐỘNG trong 1 câu chat (ví dụ: "Nhập 5 thùng mì, 4 thùng pepsi" -> 2 actions inventory_in).
2. Quy đổi đơn vị kho (inventory_in):
   - Dựa vào \`aliases\`, \`pack_unit\`, \`pack_quantity\` của mặt hàng.
   - Nếu nhập theo đơn vị lớn (\`pack_unit\`, vd: thùng, lốc, hộp), đặt \`is_pack = true\`, \`unit_used = pack_unit\`, \`total_base_units = quantity * pack_quantity\`.
   - Nếu nhập theo đơn vị cơ sở (\`unit\`, vd: lon, gói, chai, ly), đặt \`is_pack = false\`, \`pack_quantity = 1\`, \`total_base_units = quantity\`.
3. Kiểm kê kho (inventory_audit):
   - Khi người dùng chốt tồn cuối ngày (vd: "Chốt tủ còn 12 bò húc"), điền \`actual_stock = 12\`, \`current_stock\` từ danh sách kho.
4. Xử lý MƠ HỒ (Clarification):
   - Nếu nói chung chung trùng nhiều mặt hàng trong kho (vd: "nhập 5 thùng mì" khi có cả "Mì Hảo Hảo" và "Mì Ly"), đặt \`needs_clarification = true\`, \`actions = []\`, viết \`clarification_question\` và tạo \`clarification_options\` với \`resolved_prompt\`.
5. Quy đổi tiền Việt trong câu nói tự nhiên (revenue_create):
   - "2tr3" / "2.3tr" = 2300000; "850k" = 850000; "20k" = 20000; "1tr2" = 1200000.
   - Nếu không nói rõ \`cash_amount\`, tự tính: \`cash_amount = (pc_revenue + service_revenue + other_revenue) - transfer_amount\` (nếu >= 0), ngược lại 0.
   - Mặc định \`report_date\` = "${ctx.currentDate}", \`shift_name\` = "${ctx.currentShift}".
6. Chấm công theo giờ làm (attendance_log):
   - Khớp tên nhân viên trong \`users\` (không phân biệt hoa thường/dấu). Mặc định \`work_date = "${ctx.currentDate}"\`, \`shift_name = "${ctx.currentShift}"\`.
   - Nếu có khoảng giờ (vd: "Lan làm 7h đến 15h", "Hùng 15:00-23:00", "Minh làm 23h tới 7h"), điền \`check_in_hm\` ("HH:mm"), \`check_out_hm\` ("HH:mm"), và tự tính \`hours_worked\` (số giờ làm, vd: 8).
   - "đi muộn 15p" -> \`status = "late"\`, \`late_minutes = 15\`; "nghỉ phép" -> \`status = "excused_leave"\`; "nghỉ không phép" -> \`status = "unexcused_leave"\`; bình thường -> \`status = "present"\`.
7. Tra cứu số liệu (query_report):
   - Khi người dùng hỏi ("Hôm nay doanh thu sao rồi?", "Còn bao nhiêu pepsi?", "Tháng này Lan làm bao nhiêu giờ?"), tạo action \`query_report\` với \`query_types\` phù hợp (\`revenue\`, \`inventory\`, \`attendance\`).
8. Chỉ trả về JSON hợp lệ theo schema, ngôn ngữ 100% tiếng Việt tự nhiên.`;
}

function normalizeVi(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

function parseViMoney(raw: string): number {
  const s = normalizeVi(raw).replace(/,/g, ".").replace(/\s+/g, "");
  const trShort = s.match(/^(\d+)tr(\d+)$/);
  if (trShort) {
    const major = Number.parseInt(trShort[1], 10);
    const fracStr = trShort[2];
    const frac = Number.parseInt(fracStr, 10) / Math.pow(10, fracStr.length);
    return Math.round((major + frac) * 1_000_000);
  }
  const trDec = s.match(/^(\d+(?:\.\d+)?)(?:tr|trieu)$/);
  if (trDec) {
    return Math.round(Number.parseFloat(trDec[1]) * 1_000_000);
  }
  const kMatch = s.match(/^(\d+(?:\.\d+)?)(?:k|nghin|ngan)$/);
  if (kMatch) {
    return Math.round(Number.parseFloat(kMatch[1]) * 1_000);
  }
  const plain = s.replace(/[^\d]/g, "");
  return plain ? Number.parseInt(plain, 10) : 0;
}

function findInventoryItem(
  clauseNorm: string,
  items: DynamicContext["inventoryItems"]
) {
  let best: DynamicContext["inventoryItems"][number] | null = null;
  let bestScore = 0;

  for (const item of items) {
    const candidates = [item.name, ...(item.aliases ?? [])]
      .map((c) => normalizeVi(c))
      .filter(Boolean);
    for (const c of candidates) {
      if (clauseNorm.includes(c)) {
        const score = c.length;
        if (score > bestScore) {
          bestScore = score;
          best = item;
        }
      }
    }
  }
  return best;
}

function findUser(clauseNorm: string, users: DynamicContext["users"]) {
  let best: DynamicContext["users"][number] | null = null;
  let bestLen = 0;
  for (const user of users) {
    const uNorm = normalizeVi(user.name);
    if (uNorm && clauseNorm.includes(uNorm) && uNorm.length > bestLen) {
      best = user;
      bestLen = uNorm.length;
    }
  }
  return best;
}

function formatHm(hour: number, minute: number): string {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function computeHmDiff(inHm: string, outHm: string): number {
  const [inH, inM] = inHm.split(":").map(Number);
  const [outH, outM] = outHm.split(":").map(Number);
  let start = inH * 60 + inM;
  let end = outH * 60 + outM;
  if (end <= start) end += 24 * 60;
  return Math.round(((end - start) / 60) * 10) / 10;
}

function analyzePromptWithFallback(params: {
  promptText: string;
  context: DynamicContext;
  imageBase64?: string | null;
}): GeminiAnalysisResult {
  const raw = params.promptText.trim();
  const norm = normalizeVi(raw);
  const { context } = params;

  if (!raw && params.imageBase64) {
    const defaultItem = context.inventoryItems[0];
    if (defaultItem) {
      return {
        assistant_message:
          "Đã nhận diện hóa đơn đính kèm (Chế độ Demo). Vui lòng kiểm tra thông tin nhập kho dưới đây.",
        needs_clarification: false,
        actions: [
          {
            intent: "inventory_in",
            summary: `Nhập 2 ${defaultItem.pack_unit ?? defaultItem.unit} ${defaultItem.name}`,
            inventory_in: {
              item_id: defaultItem.id,
              item_name: defaultItem.name,
              quantity: 2,
              unit_used: defaultItem.pack_unit ?? defaultItem.unit,
              is_pack: Boolean(defaultItem.pack_unit),
              pack_quantity: defaultItem.pack_quantity || 1,
              total_base_units: 2 * (defaultItem.pack_quantity || 1),
              base_unit: defaultItem.unit,
              note: "Trích xuất từ ảnh hóa đơn (Demo)",
            },
          },
        ],
      };
    }
  }

  // 1. Query reports
  if (
    norm.includes("?") ||
    norm.includes("bao nhieu") ||
    norm.includes("sao roi") ||
    norm.includes("kiem tra") ||
    norm.includes("ton kho") ||
    norm.includes("con bao") ||
    norm.includes("con may") ||
    norm.includes("doanh thu hom nay") ||
    norm.includes("bao cao")
  ) {
    const topics: QueryReportTopic[] = [];
    if (norm.includes("doanh thu") || norm.includes("tien")) {
      topics.push("revenue");
    }
    if (
      norm.includes("kho") ||
      norm.includes("nuoc") ||
      norm.includes("pepsi") ||
      norm.includes("bo huc") ||
      norm.includes("mi") ||
      norm.includes("sting")
    ) {
      topics.push("inventory");
    }
    if (
      norm.includes("cham cong") ||
      norm.includes("gio lam") ||
      norm.includes("nhan vien") ||
      norm.includes("di muon")
    ) {
      topics.push("attendance");
    }
    if (topics.length === 0) {
      topics.push("revenue", "inventory");
    }

    const matchedItem = findInventoryItem(norm, context.inventoryItems);

    return {
      assistant_message: "Dưới đây là số liệu bạn cần tra cứu:",
      needs_clarification: false,
      actions: [
        {
          intent: "query_report",
          summary: `Tra cứu ${topics.join(", ")}`,
          query_report: {
            query_types: topics,
            date: context.currentDate,
            item_name: matchedItem?.name,
            question: raw,
          },
        },
      ],
    };
  }

  // 2. Attendance log (supports time range like "Lan làm 7h đến 15h" or "Hùng 15:00-23:00")
  const matchedUser = findUser(norm, context.users);
  if (
    matchedUser ||
    norm.includes("di muon") ||
    norm.includes("nghi phep") ||
    norm.includes("cham cong")
  ) {
    const user = matchedUser ?? context.users[0];
    if (user) {
      let status: AttendanceStatus = "present";
      let lateMinutes = 0;

      const lateMatch = norm.match(/(?:muon|tre)\s*(\d+)\s*(?:p|phut|m)?/);
      if (norm.includes("nghi khong phep")) {
        status = "unexcused_leave";
      } else if (norm.includes("nghi phep") || norm.includes("xin nghi")) {
        status = "excused_leave";
      } else if (norm.includes("muon") || norm.includes("tre")) {
        status = "late";
        lateMinutes = lateMatch ? Number.parseInt(lateMatch[1], 10) : 15;
      }

      // Extract time range e.g. "7h den 15h", "07:00-15:00", "15h30 toi 23h"
      const timeRangeMatch = norm.match(
        /(\d{1,2})(?:h|:(\d{2}))?h?\s*(?:den|toi|-|->)\s*(\d{1,2})(?:h|:(\d{2}))?h?/
      );
      let checkInHm: string | undefined;
      let checkOutHm: string | undefined;
      let hoursWorked: number | undefined;
      let shiftName = context.currentShift;

      if (timeRangeMatch) {
        const inH = Math.min(23, Number.parseInt(timeRangeMatch[1], 10));
        const inM = timeRangeMatch[2]
          ? Math.min(59, Number.parseInt(timeRangeMatch[2], 10))
          : 0;
        const outH = Math.min(23, Number.parseInt(timeRangeMatch[3], 10));
        const outM = timeRangeMatch[4]
          ? Math.min(59, Number.parseInt(timeRangeMatch[4], 10))
          : 0;

        checkInHm = formatHm(inH, inM);
        checkOutHm = formatHm(outH, outM);
        hoursWorked = computeHmDiff(checkInHm, checkOutHm);

        if (inH >= 6 && inH < 14) shiftName = "Ca Sáng";
        else if (inH >= 14 && inH < 22) shiftName = "Ca Chiều";
        else shiftName = "Ca Đêm";
      }

      const statusLabel =
        status === "late"
          ? `Đi muộn ${lateMinutes} phút`
          : status === "excused_leave"
            ? "Nghỉ có phép"
            : status === "unexcused_leave"
              ? "Nghỉ không phép"
              : checkInHm && checkOutHm
                ? `${checkInHm} - ${checkOutHm} (${hoursWorked} giờ)`
                : "Đúng giờ";

      return {
        assistant_message: `Đã ghi nhận chấm công cho ${user.name}. Vui lòng xác nhận.`,
        needs_clarification: false,
        actions: [
          {
            intent: "attendance_log",
            summary: `Chấm công ${user.name}: ${statusLabel}`,
            attendance_log: {
              user_id: user.id,
              user_name: user.name,
              work_date: context.currentDate,
              shift_name: shiftName,
              status,
              late_minutes: lateMinutes,
              check_in_hm: checkInHm,
              check_out_hm: checkOutHm,
              hours_worked: hoursWorked,
              note: raw,
            },
          },
        ],
      };
    }
  }

  // 3. Revenue create
  if (
    norm.includes("tien may") ||
    norm.includes("doanh thu") ||
    norm.includes("ca sang") ||
    norm.includes("ca chieu") ||
    norm.includes("ca dem")
  ) {
    let shiftName = context.currentShift;
    if (norm.includes("ca sang")) shiftName = "Ca Sáng";
    else if (norm.includes("ca chieu")) shiftName = "Ca Chiều";
    else if (norm.includes("ca dem")) shiftName = "Ca Đêm";

    const pcMatch = norm.match(
      /(?:tien may|may)\s*(\d+(?:[.,]\d+)?\s*(?:tr\d*|trieu|k)?)/
    );
    const svcMatch = norm.match(
      /(?:dich vu|nuoc|do an)\s*(\d+(?:[.,]\d+)?\s*(?:tr\d*|trieu|k)?)/
    );
    const otherMatch = norm.match(
      /(?:thu khac|khac)\s*(\d+(?:[.,]\d+)?\s*(?:tr\d*|trieu|k)?)/
    );
    const ckMatch = norm.match(
      /(?:ck|chuyen khoan)\s*(\d+(?:[.,]\d+)?\s*(?:tr\d*|trieu|k)?)/
    );
    const expMatch = norm.match(
      /(?:chi(?:\s+mua\s+\w+)?)\s*(\d+(?:[.,]\d+)?\s*(?:tr\d*|trieu|k)?)/
    );

    const pcRev = pcMatch ? parseViMoney(pcMatch[1]) : 0;
    const svcRev = svcMatch ? parseViMoney(svcMatch[1]) : 0;
    const otherRev = otherMatch ? parseViMoney(otherMatch[1]) : 0;
    const transfer = ckMatch ? parseViMoney(ckMatch[1]) : 0;
    const expense = expMatch ? parseViMoney(expMatch[1]) : 0;
    const totalRev = pcRev + svcRev + otherRev;
    const cash = Math.max(0, totalRev - transfer);

    return {
      assistant_message: `Đã bóc tách báo cáo doanh thu ${shiftName}. Vui lòng kiểm tra trước khi lưu.`,
      needs_clarification: false,
      actions: [
        {
          intent: "revenue_create",
          summary: `Doanh thu ${shiftName}: Tổng ${new Intl.NumberFormat("vi-VN").format(totalRev)}đ`,
          revenue_create: {
            report_date: context.currentDate,
            shift_name: shiftName,
            pc_revenue: pcRev,
            service_revenue: svcRev,
            other_revenue: otherRev,
            cash_amount: cash,
            transfer_amount: transfer,
            expense_amount: expense,
            expense_note: expense > 0 ? raw : undefined,
            actual_cash_counted: null,
            note: "Nhập qua Trợ lý AI",
          },
        },
      ],
    };
  }

  // 4. Inventory audit
  if (
    norm.includes("chot tu") ||
    norm.includes("kiem ke") ||
    norm.includes("ton cuoi") ||
    norm.includes("con lai")
  ) {
    const matchedItem = findInventoryItem(norm, context.inventoryItems);
    if (matchedItem) {
      const qtyMatch = norm.match(/(\d+)/);
      const actualStock = qtyMatch ? Number.parseInt(qtyMatch[1], 10) : 0;
      return {
        assistant_message: `Đã ghi nhận kiểm kê ${matchedItem.name}. Vui lòng xác nhận.`,
        needs_clarification: false,
        actions: [
          {
            intent: "inventory_audit",
            summary: `Chốt tồn ${matchedItem.name}: ${actualStock} ${matchedItem.unit}`,
            inventory_audit: {
              item_id: matchedItem.id,
              item_name: matchedItem.name,
              actual_stock: actualStock,
              current_stock: matchedItem.current_stock,
              base_unit: matchedItem.unit,
              note: raw,
            },
          },
        ],
      };
    }
  }

  // 5. Inventory in
  if (
    norm.includes("nhap") ||
    norm.includes("them") ||
    /\d+\s*(?:thung|loc|hop|goi|lon|chai|ly)/.test(norm)
  ) {
    const clauses = raw
      .replace(/^(nhập kho|nhập|thêm)\s+/i, "")
      .split(/[,;\n]+|\bvà\b/i)
      .map((c) => c.trim())
      .filter(Boolean);

    const actions: ParsedAiAction[] = [];
    for (const clause of clauses) {
      const cNorm = normalizeVi(clause);
      const qtyMatch = cNorm.match(/(\d+)/);
      const qty = qtyMatch ? Number.parseInt(qtyMatch[1], 10) : 1;
      const item = findInventoryItem(cNorm, context.inventoryItems);
      if (!item) continue;

      const packNorm = item.pack_unit ? normalizeVi(item.pack_unit) : "thung";
      const isPack =
        Boolean(item.pack_unit) &&
        (cNorm.includes(packNorm) ||
          cNorm.includes("thung") ||
          cNorm.includes("loc") ||
          cNorm.includes("hop"));
      const packQty = isPack ? Math.max(1, item.pack_quantity) : 1;
      const unitUsed = isPack && item.pack_unit ? item.pack_unit : item.unit;
      const totalBase = qty * packQty;

      actions.push({
        intent: "inventory_in",
        summary: `Nhập ${qty} ${unitUsed} ${item.name} (+${totalBase} ${item.unit})`,
        inventory_in: {
          item_id: item.id,
          item_name: item.name,
          quantity: qty,
          unit_used: unitUsed,
          is_pack: isPack,
          pack_quantity: packQty,
          total_base_units: totalBase,
          base_unit: item.unit,
          note: `Nhập kho qua Trợ lý AI (${qty} ${unitUsed})`,
        },
      });
    }

    if (actions.length > 0) {
      return {
        assistant_message: `Đã nhận diện ${actions.length} mặt hàng nhập kho. Vui lòng kiểm tra và xác nhận.`,
        needs_clarification: false,
        actions,
      };
    }
  }

  // Fallback clarification with quick demo prompts
  return {
    assistant_message:
      "Chế độ Demo chưa nhận diện được câu lệnh này. Bạn có thể thử một trong các mẫu dưới đây:",
    needs_clarification: true,
    clarification_question: "Chọn nhanh một câu lệnh mẫu để kiểm thử:",
    clarification_options: [
      {
        label: "Lan làm 7h đến 15h",
        resolved_prompt: "Lan làm 7h đến 15h",
      },
      {
        label: "Nhập 5 thùng mì, 4 thùng pepsi",
        resolved_prompt: "nhập 5 thùng mì, 4 thùng pepsi",
      },
      {
        label: "Ca sáng tiền máy 2tr3, nước 850k",
        resolved_prompt: "ca sáng tiền máy 2tr3, nước 850k, ck 1tr2",
      },
      {
        label: "Hôm nay doanh thu sao rồi?",
        resolved_prompt: "doanh thu hôm nay",
      },
    ],
    actions: [],
  };
}

export async function analyzePromptWithGemini(params: {
  promptText: string;
  context: DynamicContext;
  imageBase64?: string | null;
  imageMimeType?: string | null;
}): Promise<GeminiAnalysisResult> {
  if (!isGeminiConfigured()) {
    return analyzePromptWithFallback({
      promptText: params.promptText,
      context: params.context,
      imageBase64: params.imageBase64,
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Thiếu biến môi trường GEMINI_API_KEY.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  const parts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [];

  if (params.imageBase64 && params.imageMimeType) {
    const cleanBase64 = params.imageBase64.replace(
      /^data:[^;]+;base64,/,
      ""
    );
    parts.push({
      inlineData: {
        mimeType: params.imageMimeType,
        data: cleanBase64,
      },
    });
  }

  const textPrompt =
    params.promptText.trim() ||
    "Hãy phân tích hình ảnh đính kèm và trích xuất dữ liệu nhập kho hoặc doanh thu.";
  parts.push({ text: textPrompt });

  const response = await ai.models.generateContent({
    model,
    contents: [
      {
        role: "user",
        parts,
      },
    ],
    config: {
      systemInstruction: buildSystemInstruction(params.context),
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1,
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error("Gemini không trả về dữ liệu phân tích.");
  }

  const parsed = JSON.parse(rawText) as GeminiAnalysisResult;
  return {
    assistant_message:
      parsed.assistant_message || "Đã phân tích yêu cầu của bạn.",
    needs_clarification: Boolean(parsed.needs_clarification),
    clarification_question: parsed.clarification_question,
    clarification_options: parsed.clarification_options ?? [],
    actions: Array.isArray(parsed.actions) ? parsed.actions : [],
  };
}
