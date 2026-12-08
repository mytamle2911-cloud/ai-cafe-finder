import type { SearchIntent } from "./search-intent";

const outletExpression =
  /(?:chỗ\s*cắm\s*sạc|ổ\s*cắm(?:\s*(?:điện|sạc))?|ổ\s*điện)/u;
const outletOnlyRequirement =
  /^(?:(?:có|cần|muốn|yêu cầu|bàn|quán|cafe|cà phê|chỗ ngồi)\s+)*(?:ổ\s*cắm(?:\s*(?:điện|sạc))?|ổ\s*điện|chỗ\s*cắm\s*sạc)$/u;

type OutletTarget = "table" | "cafe";

interface ValidationDiagnostics {
  validationFailures?: readonly {
    field: string;
    category: string;
  }[];
}

export function getInvalidIntentClarification(
  diagnostics?: ValidationDiagnostics,
): string {
  const hasUnknownPriceLabel = diagnostics?.validationFailures?.some(
    (failure) =>
      failure.field === "filters.priceRange" &&
      failure.category === "unknown_price_label",
  );

  return hasUnknownPriceLabel
    ? "Bạn muốn tìm quán trong khoảng giá bao nhiêu?"
    : "Mình chưa hiểu chính xác yêu cầu tìm kiếm. Bạn có thể diễn đạt lại giúp mình không?";
}

export function normalizeExplicitPowerOutletIntent(
  intent: SearchIntent,
  query: string,
): SearchIntent {
  const normalizedQuery = query.normalize("NFC").toLocaleLowerCase("vi");
  const outletMatch = outletExpression.exec(normalizedQuery);
  if (!outletMatch) return intent;

  const outletEnd = outletMatch.index + outletMatch[0].length;
  const separators = /[,.!?;。]/u;
  const beforeOutlet = normalizedQuery.slice(0, outletMatch.index);
  const clauseStart = Math.max(
    beforeOutlet.lastIndexOf(","),
    beforeOutlet.lastIndexOf("."),
    beforeOutlet.lastIndexOf("!"),
    beforeOutlet.lastIndexOf("?"),
    beforeOutlet.lastIndexOf(";"),
    beforeOutlet.lastIndexOf("。"),
  ) + 1;
  const afterOutlet = normalizedQuery.slice(outletEnd);
  const nextSeparator = afterOutlet.search(separators);
  const clauseEnd =
    nextSeparator === -1
      ? normalizedQuery.length
      : outletEnd + nextSeparator;
  const clausePrefix = normalizedQuery
    .slice(clauseStart, outletMatch.index)
    .trim();
  const clauseSuffix = normalizedQuery.slice(outletEnd, clauseEnd).trim();

  function lastSubject(text: string): { target: OutletTarget; index: number } | null {
    const subjects: Array<[OutletTarget, string]> = [
      ["table", "bàn"],
      ["table", "chỗ ngồi"],
      ["cafe", "quán"],
      ["cafe", "cafe"],
      ["cafe", "cà phê"],
    ];
    let result: { target: OutletTarget; index: number } | null = null;
    for (const [target, subject] of subjects) {
      const index = text.lastIndexOf(subject);
      if (index >= 0 && (!result || index > result.index)) {
        result = { target, index };
      }
    }
    return result;
  }

  function firstSubject(text: string): { target: OutletTarget; index: number } | null {
    const subjects: Array<[OutletTarget, string]> = [
      ["table", "bàn"],
      ["table", "chỗ ngồi"],
      ["cafe", "quán"],
      ["cafe", "cafe"],
      ["cafe", "cà phê"],
    ];
    let result: { target: OutletTarget; index: number } | null = null;
    for (const [target, subject] of subjects) {
      const index = text.indexOf(subject);
      if (index >= 0 && (!result || index < result.index)) {
        result = { target, index };
      }
    }
    return result;
  }

  const target =
    lastSubject(clausePrefix)?.target ??
    firstSubject(clauseSuffix)?.target ??
    lastSubject(beforeOutlet.slice(0, clauseStart))?.target ??
    null;
  if (!target) return intent;

  const noRequirement =
    /(?:^|\s)(?:không|chẳng|chưa)\s+(?:cần|yêu cầu|bắt buộc|nhất thiết)(?:\s+(?:bàn|có|phải|một)){0,3}\s*$/u.test(
      clausePrefix,
    );
  const explicitlyAbsent =
    /(?:^|\s)(?:không|chẳng)\s+(?:có|muốn(?:\s+(?:bàn|có)){0,2}\s+có|muốn)\s*$/u.test(
      clausePrefix,
    );
  const explicitlyPresent =
    /(?:^|\s)(?:có|với|kèm|cần|yêu cầu|phải|muốn|gần)\s*$/u.test(
      clausePrefix,
    ) ||
    /^(?:(?:cho|dành cho)\s+)?(?:bàn|chỗ ngồi|quán|cafe|cà phê)(?:\s|$)/u.test(
      clauseSuffix,
    );

  if (!noRequirement && !explicitlyAbsent && !explicitlyPresent) {
    return intent;
  }

  const filters = { ...intent.filters };
  const tableRequirements = { ...filters.tableRequirements };

  if (target === "table") {
    delete filters.hasPowerOutlets;
    if (noRequirement) {
      delete tableRequirements.powerOutlet;
    } else {
      tableRequirements.powerOutlet = !explicitlyAbsent;
    }
    filters.tableRequirements = tableRequirements;
  } else {
    delete tableRequirements.powerOutlet;
    if (noRequirement) {
      delete filters.hasPowerOutlets;
    } else {
      filters.hasPowerOutlets = !explicitlyAbsent;
    }
    filters.tableRequirements = tableRequirements;
  }

  const isOutletOnly = (requirement: string) =>
    outletOnlyRequirement.test(
      requirement
        .normalize("NFC")
        .toLocaleLowerCase("vi")
        .replace(/[.,!?;。]+$/u, "")
        .trim(),
    );

  return {
    ...intent,
    filters,
    ambiguousRequirements: intent.ambiguousRequirements.filter(
      (requirement) => !isOutletOnly(requirement),
    ),
    unsupportedRequirements: intent.unsupportedRequirements.filter(
      (requirement) => !isOutletOnly(requirement),
    ),
  };
}
