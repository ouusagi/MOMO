type OCRParsedResult = {
  title: string;
  amount: string;
  date: Date | null;
};

const extractReceiptAmount = (text: string): string => {
  // 1. OCR 텍스트 정규화
  const lines = text
    .normalize("NFKC")
    .replace(/합\s*계/g, "합계")
    .replace(/合\s*計/g, "合計")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  // 2. 문자열에서 금액 추출
  const parseAmount = (value = ""): number | null => {
    const match = value.match(
      /^[¥₩#]?\s*(\d+(?:[,.]\s*\d{3})*)\s*[원円]?\s*\)?$/,
    );

    if (!match) return null;

    const amount = Number(match[1].replace(/\D/g, ""));

    return Number.isSafeInteger(amount) && amount <= 999999999
      ? amount
      : null;
  };

  // 3. 금액 관련 키워드
  const totalKeywords =
    /^(?:결제\s*금액|받을\s*금액|청구\s*금액|카드\s*청구액|합계금액|합계|총\s*액|合計|総\s*計|お会計|ご請求)\s*:?\s*(.*)$/;

  // 일부 문자가 잘못 인식된 합계 후보
  const weakTotalKeywords =
    /^(?:계|合\s*十)\s*:?\s*(.*)$/;

  const taxKeywords =
    /^(?:부가\s*세(?:액)?|消費税(?:等)?|内税)\s*:?\s*(.*)$/;

  const baseKeywords =
    /^(?:공급\s*가액|과세\s*(?:금액|물품가액|매출)|거래\s*금액|小\s*計(?:\s*\(税抜[^)]*\))?)\s*:?\s*(.*)$/;

  // 4. 금액 후보 및 신뢰도 점수 관리
  const scores = new Map<number, number>();

  const addCandidate = (
    amount: number | null,
    score: number,
  ) => {
    if (amount === null || amount <= 0) return;

    scores.set(
      amount,
      Math.max(scores.get(amount) ?? 0, score),
    );
  };

  const values = lines.map(parseAmount);

  const countAmount = (amount: number): number =>
    values.filter((value) => value === amount).length;

  // 5. 합계 키워드 주변 금액 탐색
  for (let i = 0; i < lines.length; i++) {
    const match =
      lines[i].match(totalKeywords) ??
      lines[i].match(weakTotalKeywords);

    if (!match) continue;

    const isStrong = totalKeywords.test(lines[i]);
    const tail = match[1].trim();
    const inlineAmount = parseAmount(tail);

    // 합계수량 등 관련 없는 키워드 제외
    if (tail && inlineAmount === null) continue;

    // 합계와 같은 줄
    addCandidate(inlineAmount, isStrong ? 10 : 4);

    // 합계 바로 다음 줄
    const nextAmount = values[i + 1] ?? null;

    if (!tail && !lines[i + 1]?.endsWith(")")) {
      addCandidate(nextAmount, isStrong ? 9 : 4);
    }

    // 합계 주변에서 반복되는 금액 탐색
    if (!tail) {
      for (
        let j = Math.max(0, i - 1);
        j < Math.min(lines.length, i + 10);
        j++
      ) {
        const candidate = values[j];

        if (
          candidate === null ||
          lines[j].endsWith(")")
        ) {
          continue;
        }

        if (countAmount(candidate) >= 2) {
          addCandidate(candidate, isStrong ? 6 : 5);
        }
      }
    }
  }

  // 6. 세전 금액 + 세금 교차 검증
  for (let i = 0; i < lines.length; i++) {
    const baseMatch = lines[i].match(baseKeywords);

    if (!baseMatch) continue;

    const inlineBase = parseAmount(baseMatch[1]);
    const baseAmount =
      inlineBase ?? values[i + 1] ?? null;

    for (
      let j = i + 1;
      j <= Math.min(i + 3, lines.length - 1);
      j++
    ) {
      const taxMatch = lines[j].match(taxKeywords);

      if (!taxMatch) continue;

      const taxAmount =
        parseAmount(taxMatch[1]) ??
        values[j + 1] ??
        null;

      const pairs: [number, number][] = [];

      // 항목별 금액이 인접한 경우
      if (
        baseAmount !== null &&
        taxAmount !== null &&
        j > i + (inlineBase === null ? 1 : 0)
      ) {
        pairs.push([baseAmount, taxAmount]);
      }

      // 항목명과 금액이 분리된 경우
      if (
        j === i + 1 &&
        inlineBase === null &&
        !baseMatch[1] &&
        !taxMatch[1]
      ) {
        const nearbyAmounts = values
          .slice(j + 1, j + 10)
          .filter((value): value is number => value !== null);

        if (nearbyAmounts.length >= 2) {
          pairs.push([
            nearbyAmounts[0],
            nearbyAmounts[1],
          ]);
        }
      }

      for (const [base, tax] of pairs) {
        if (base <= 0 || tax <= 0 || tax > base) continue;

        const sum = base + tax;

        // 합계 뒤에 잘못 인식된 숫자가 붙은 경우 검증
        const hasMalformedTotal = lines.some((line) => {
          const match = line.match(
            /^[¥₩]?\s*(\d+[,.]\d{3})\d{1,2}$/,
          );

          return (
            match !== null &&
            Number(match[1].replace(/\D/g, "")) === sum
          );
        });

        // 계산 결과가 실제 OCR 금액과 일치하는 경우
        if (countAmount(sum) > 0 || hasMalformedTotal) {
          addCandidate(sum, 8);
        }
      }
    }
  }

  // 7. 일본 영수증의 세율별 대상 금액 검증
  const taxGroups: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    if (/^\(?\s*\d+%\s*対象/.test(lines[i])) {
      const value = values[i + 1] ?? null;

      if (value !== null) {
        taxGroups.push(value);
      }
    }
  }

  if (taxGroups.length >= 2) {
    const sum = taxGroups.reduce(
      (total, value) => total + value,
      0,
    );

    if (countAmount(sum) > 0) {
      addCandidate(sum, 8);
    }
  }

  // 8. 신뢰도가 가장 높은 금액 선택
  const ranked = [...scores.entries()].sort(
    (a, b) => b[1] - a[1],
  );

  const best = ranked[0];
  const second = ranked[1];

  // 신뢰도가 부족하거나 동점이면 빈 문자열 반환
  if (
    !best ||
    best[1] < 6 ||
    best[1] <= (second?.[1] ?? 0)
  ) {
    return "";
  }

  return String(best[0]);
};

export const parseReceiptText = (text: string): OCRParsedResult => {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  // 1. 날짜 추출
  let date: Date | null = null;

  const japaneseDateRegex = /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/;

  const numericDateRegex = /(\d{4})[./-]\s*(\d{1,2})[./-]\s*(\d{1,2})/;

  for (const line of lines) {
    const match = line.match(japaneseDateRegex) ?? line.match(numericDateRegex);

    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);

      const parsedDate = new Date(year, month - 1, day);

      if (
        parsedDate.getFullYear() === year &&
        parsedDate.getMonth() === month - 1 &&
        parsedDate.getDate() === day
      ) {
        date = parsedDate;
        break;
      }
    }
  }

  // 2. 가격 추출
  const amount = extractReceiptAmount(text);

  // 3. 가게명 후보 추출
  const title =
    lines.find((line) => {
      if (line.length < 2) return false;

      if (
        /年.*月.*日|電話|TEL|〒|https?:|合\s*計|総\s*計|小\s*計|内\s*税|消費税|お預かり|お釣り|点数|人数|No\.|합\s*계|총\s*액|결제\s*금액|받을\s*금액|부가세|부가가치세|사업자등록번호|대표자|전화번호|거스름돈/i.test(
          line,
        )
      ) {
        return false;
      }

      // 전화번호처럼 숫자가 많은 줄 제외
      const digits = line.replace(/\D/g, "");
      if (digits.length >= 7) return false;

      // 주소 후보 제외
      if (/\d+\s*[-丁目番地]/.test(line)) return false;

      return true;
    }) ?? "";

  return {
    title,
    amount,
    date,
  };
};
