// Only this small fixed vocabulary may leave VORVAN. No PDF text, identifiers,
// account numbers, balances, exact ratios, scores or dates enter the model prompt.
export type Signals = {
  repayment: "late_marker" | "on_time_marker" | "unclear";
  utilisation: "below_30" | "30_to_74" | "75_or_more" | "unclear";
  overdue: "amount_due" | "zero_reported" | "unclear";
  dpd: "positive" | "zero_or_standard" | "unclear";
};
export function classify(raw: string): Signals | null {
  const text = raw.normalize("NFKC").toLowerCase().replace(/[\s\u00a0]+/g, " ");
  if (!/\b(cibil|experian|equifax|crif|credit (?:information )?report|credit score|credit history)\b/.test(text)) return null;
  const dpdValues: string[] = [];
  for (const match of text.matchAll(/\b(?:dpd|days past due|payment history|repayment history)\b(?:\s*\(dpd\))?[\s:|-]*((?:(?:std|xxx|[0-9]{1,3})(?:\s*[,/| -]\s*|(?=\b))){1,48})/g)) {
    dpdValues.push(...(match[1].match(/\b(?:std|\d{1,3})\b/g) || []));
  }
  const positive = dpdValues.some(x => Number(x) > 0);
  const late = positive || /\b(?:missed|late) payments?[: ]+[1-9]\d*\b|(?:repayment|payment) history\s*[:|-]?\s*(?:poor|late|irregular)\b/.test(text);
  const onTime = /\b(?:on[- ]time payments?|payment history|repayment history)\s*[:|-]?\s*(?:100\s*%|on[- ]time|regular|excellent)\b/.test(text);
  const ratios = Array.from(text.matchAll(/\b(?:credit(?: card)? |card |limit )?utili[sz]ation(?: ratio| rate)?\s*[:|-]?\s*(\d{1,3}(?:\.\d+)?)\s*%/g), m => Number(m[1]));
  const overdue = Array.from(text.matchAll(/\b(?:amount overdue|overdue amount|total overdue|past due amount|overdue)\b\s*[:|-]?\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*(?:\.\d+)?)(?![\d.,%])/g), m => Number(m[1].replaceAll(",", "")));
  const ratio = ratios.length ? Math.max(...ratios) : null;
  const signals: Signals = {
    repayment: late ? "late_marker" : onTime || dpdValues.length ? "on_time_marker" : "unclear",
    utilisation: ratio === null ? "unclear" : ratio >= 75 ? "75_or_more" : ratio >= 30 ? "30_to_74" : "below_30",
    overdue: overdue.some(v => v > 0) ? "amount_due" : overdue.some(v => v === 0) ? "zero_reported" : "unclear",
    dpd: positive ? "positive" : dpdValues.length ? "zero_or_standard" : "unclear",
  };
  return Object.values(signals).every(v => v === "unclear") ? null : signals;
}
const labels = {
  repayment: {late_marker:"A late-payment marker was found.",on_time_marker:"An on-time or standard payment marker was found.",unclear:"Repayment history could not be read reliably."},
  utilisation: {below_30:"Highest recognised utilisation is below 30%.","30_to_74":"Highest recognised utilisation is between 30% and 75% (exclusive of 75%).","75_or_more":"Highest recognised utilisation is at least 75%.",unclear:"No clearly labelled utilisation percentage was found."},
  overdue: {amount_due:"An overdue amount is listed.",zero_reported:"A zero overdue entry was found.",unclear:"The overdue amount could not be confirmed."},
  dpd: {positive:"A positive days past due (DPD) entry was found.",zero_or_standard:"A zero DPD or standard entry was found.",unclear:"Days past due (DPD) could not be confirmed."}
};
export function makeReview(signals: Signals, ai?: unknown) {
  const facts = [labels.repayment[signals.repayment], labels.utilisation[signals.utilisation],
    labels.overdue[signals.overdue]+" "+labels.dpd[signals.dpd]];
  const base = {
    source: "guide", facts,
    explanations: [
      "Check the payment grid month by month. One entry cannot describe every account.",
      "Utilisation compares a card’s reported balance with its credit limit. Check each statement for the exact figures.",
      "DPD records how late a payment was. A historical delay may remain visible after an overdue balance is cleared."
    ],
    steps: [
      signals.overdue === "amount_due" || signals.dpd === "positive" ?
        "Compare each flagged entry with your statements and confirm any amount still due with the lender." :
        "Compare the report with your statements and flag any unfamiliar accounts or incorrect dates.",
      "Set reminders before due dates. Ask the lender about any payment difficulty and keep receipts.",
      "Check card balances against limits, review the next report and dispute errors through the lender or bureau."
    ]
  };
  const safe = (s: unknown) => typeof s === "string" && s.trim().length >= 12 && s.length <= 380 &&
    !/[<>@₹\d\u0000-\u001f]|https?:|www\.|guarantee|approval|eligible|loan offer|(?:remove|delete|erase|wipe|clear|eliminate).{0,60}(?:entr|record|histor|mark|late)|(?:will|surely|certainly).{0,60}(?:rise|boost|increase|improve|rais)|send money|password|OTP|Aadhaar/i.test(s);
  const obj = ai as {explanations?: unknown[],steps?: unknown[]};
  if (!obj || ![obj.explanations,obj.steps].every(v => Array.isArray(v) && v.length === 3 && v.every(safe))) return base;
  return {source:"gemini",facts,explanations:obj.explanations,steps:obj.steps};
}
export async function explain(signals: Signals, key: string, model: string, send: typeof fetch = fetch) {
  if (!key || !/^[a-z0-9.-]+$/.test(model)) return makeReview(signals);
  try {
    const list = {type:"ARRAY",items:{type:"STRING"},minItems:3,maxItems:3};
    const response=await send("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent", {
      method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},
      signal:AbortSignal.timeout(20000),
      body:JSON.stringify({
        systemInstruction:{parts:[{text:"You are Vyn. Provide Educational Credit Awareness & Self-Improvement Guidance for adults in India. Never promise a score increase, loan terms or deletion of accurate records. Never suggest paying for a loan or changing accurate information. Explain the supplied anonymous pattern in plain English. Return explanations in this exact order: repayment markers, credit utilisation, overdue and days past due. Then give three ordered, practical improvement steps. Each string must be one short sentence, without numbering, digits, URLs or markup. Use only the supplied markers. Unclear means unknown, never clean. A marker may refer to just one account or a historical month. No personal or lender names, amounts, invented facts, score predictions, products, approval, or lending decisions."}]},
        contents:[{role:"user",parts:[{text:JSON.stringify(signals)}]}],
        generationConfig:{responseMimeType:"application/json",responseSchema:{type:"OBJECT",
          properties:{explanations:list,steps:list},required:["explanations","steps"]},maxOutputTokens:1800}
      })
    });
    if (!response.ok) return makeReview(signals);
    const result=await response.json();
    const content=result.candidates?.[0]?.content?.parts?.filter((p:{thought?:boolean})=>!p.thought)
      .map((p:{text?:string})=>p.text||"").join("");
    return makeReview(signals,JSON.parse(content));
  } catch { return makeReview(signals); }
}
