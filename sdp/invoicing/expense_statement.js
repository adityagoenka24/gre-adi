/* Sidmark SwilERP expense statements. Runs locally in the browser. */
(function(root, factory){
  const api = factory();
  if(typeof module === "object" && module.exports) module.exports = api;
  else root.SidmarkExpenses = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function(){
  "use strict";
  const clean = value => String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  const key = value => clean(value).toLowerCase().replace(/[^a-z]/g, "");
  function amount(value){
    if(typeof value === "number") return Number.isFinite(value) ? value : NaN;
    const s = clean(value).replace(/,/g, "").replace(/^₹\s*|^Rs\.?\s*/i, "");
    return s && /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }
  function parse(rows, formatDate){
    const headerIndex = rows.findIndex(row => row.some(v => key(v) === "particulars") &&
      row.some(v => key(v) === "dramount"));
    if(headerIndex < 0) throw new Error("Could not find the Particulars and Dr.Amount columns.");
    const header = rows[headerIndex].map(key);
    const dateCol = header.indexOf("date"), voucherCol = header.indexOf("vno");
    const descCol = header.indexOf("particulars"), debitCol = header.indexOf("dramount");
    if(dateCol < 0 || voucherCol < 0) throw new Error("Could not find the Date and V.No. columns.");
    const entries = [];
    let reportedTotal = null;
    for(const row of rows.slice(headerIndex + 1)){
      const desc = clean(row[descCol]);
      if(/^total\b/i.test(desc)){
        const n = amount(row[debitCol]);
        if(Number.isFinite(n)) reportedTotal = n;
        break;
      }
      if(/^(balance as on|powered by)/i.test(desc)) break;
      const creditCol = header.indexOf("cramount");
      if(creditCol >= 0 && Number.isFinite(amount(row[creditCol])) && amount(row[creditCol]) !== 0)
        throw new Error("This statement contains credit amounts. Please review it manually.");
      const debit = amount(row[debitCol]);
      if(Number.isFinite(debit)){
        if(!desc) throw new Error("A debit transaction has no description.");
        const rawDate = row[dateCol];
        entries.push({date: typeof rawDate === "number" ? formatDate(rawDate) : clean(rawDate),
          voucher: clean(row[voucherCol]), description: desc, debit});
      } else if(clean(row[dateCol]) || clean(row[voucherCol])){
        throw new Error("A transaction is missing a valid debit amount.");
      } else if(desc && !clean(row[dateCol]) && !clean(row[voucherCol]) && entries.length){
        entries[entries.length - 1].description += " " + desc;
      }
    }
    if(!entries.length) throw new Error("No debit transactions were found.");
    const total = Math.round(entries.reduce((sum, row) => sum + row.debit, 0) * 100) / 100;
    if(reportedTotal !== null && Math.abs(total - reportedTotal) > 0.005)
      throw new Error("Transaction sum does not match the statement total. Please check the file.");
    return {entries, total};
  }
  return {parse};
});

function statementMonth(entries){
  const months = new Set();
  for(const entry of entries){
    const date = String(entry.date).trim();
    const match = date.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    const iso = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const year = match ? Number(match[3]) : iso ? Number(iso[1]) : 0;
    const month = match ? Number(match[2]) : iso ? Number(iso[2]) : 0;
    if(year >= 1900 && month >= 1 && month <= 12)
      months.add(year + "-" + String(month).padStart(2,"0"));
  }
  return Array.from(months).sort().map(value => {
    const [year, month] = value.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("en-IN", {month:"long", year:"numeric"});
  }).join(", ") || "Month unavailable";
}

function buildExpenseWorkbook(XLSX, result){
const rows = [["S.D. Pharmaceuticals — Sidmark Expense Statement"], [statementMonth(result.entries)],
  ["Date", "Voucher", "Particulars", "Debit Amount"],
  ...result.entries.map(e => [e.date, e.voucher, e.description, e.debit]),
  ["", "", "Total", result.total]];
const sheet = XLSX.utils.aoa_to_sheet(rows);
sheet["!cols"] = [{wch:13},{wch:15},{wch:Math.max(40, ...result.entries.map(e => e.description.length + 3))},{wch:18}];
sheet["!merges"] = [XLSX.utils.decode_range("A1:D1"), XLSX.utils.decode_range("A2:D2")];
for(let r=3; r<rows.length; r++) if(sheet["D"+(r+1)]) sheet["D"+(r+1)].z = "#,##0.00";
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, sheet, "Expenses");
// Set Excel's print scaling to one landscape page.
const bytes = XLSX.write(book, {type:"array", bookType:"xlsx"});
const zip = XLSX.CFB.read(new Uint8Array(bytes), {type:"buffer"});
const part = XLSX.CFB.find(zip, "/xl/worksheets/sheet1.xml");
let xml = new TextDecoder().decode(part.content);
xml = xml.replace("<dimension", '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension');
const page = '<printOptions gridLines="1" gridLinesSet="1"/><pageMargins left="0.25" right="0.25" top="0.3" bottom="0.3" header="0.1" footer="0.1"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="1"/>';
if(xml.includes("<ignoredErrors>")) xml = xml.replace("<ignoredErrors>", page + "<ignoredErrors>");
else xml = xml.replace("</worksheet>", page + "</worksheet>");
XLSX.CFB.utils.cfb_add(zip, "/xl/worksheets/sheet1.xml", new TextEncoder().encode(xml));
const output = XLSX.CFB.write(zip, {type:"array", fileType:"zip"});
  return output;
}
if(typeof module === "object" && module.exports) module.exports.buildExpenseWorkbook = buildExpenseWorkbook;

if(typeof document !== "undefined"){
  document.addEventListener("DOMContentLoaded", function(){
    const fileInput = document.getElementById("expenseFile");
    if(!fileInput) return;
    const status = document.getElementById("expenseStatus");
    const review = document.getElementById("expenseReview");
    const body = document.getElementById("expenseRows");
    const totalLine = document.getElementById("expenseTotal");
    let current = null, sourceName = "", generation = 0;
    const money = n => n.toLocaleString("en-IN", {minimumFractionDigits:2, maximumFractionDigits:2});
    function dateLabel(serial){
      const d = XLSX.SSF.parse_date_code(serial);
      return d ? String(d.d).padStart(2,"0") + "/" + String(d.m).padStart(2,"0") + "/" + d.y : String(serial);
    }
    function clear(){
      current = null; review.hidden = true; body.replaceChildren(); totalLine.textContent = "";
    }
    fileInput.addEventListener("change", async function(){
      const ticket = ++generation, file = fileInput.files[0];
      clear(); status.textContent = "";
      if(!file) return;
      try {
        if(typeof XLSX === "undefined") throw new Error("Excel library could not be loaded.");
        const data = await file.arrayBuffer();
        if(ticket !== generation) return;
        const book = XLSX.read(data, {type:"array"});
        let result, lastError;
        for(const name of book.SheetNames){
          try {
            const rows = XLSX.utils.sheet_to_json(book.Sheets[name], {header:1, defval:"", blankrows:true});
            result = SidmarkExpenses.parse(rows, dateLabel);
            break;
          } catch(e){ lastError = e; }
        }
        if(!result) throw lastError || new Error("No statement sheet found.");
        current = result; sourceName = file.name.replace(/\.[^.]+$/, "");
        for(const entry of result.entries){
          const tr = document.createElement("tr");
          for(const value of [entry.date, entry.voucher, entry.description, money(entry.debit)]){
            const td = document.createElement("td"); td.textContent = value; tr.appendChild(td);
          }
          body.appendChild(tr);
        }
        totalLine.textContent = "Total expenses: ₹" + money(result.total);
        review.hidden = false;
        status.textContent = result.entries.length + " transactions imported. Expense taxable value updated.";
        document.dispatchEvent(new CustomEvent("sidmark-expense-total", {detail:{total:result.total}}));
      } catch(e){
        if(ticket === generation) status.textContent = "Could not import: " + e.message + " Existing taxable value was left unchanged.";
      }
    });
    document.getElementById("expenseExcel").addEventListener("click", function(){
      if(!current) return;
      try {
        const output = buildExpenseWorkbook(XLSX, current);
        const url = URL.createObjectURL(new Blob([output], {type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
        const link = document.createElement("a"); link.href = url; link.download = sourceName + "_cleaned.xlsx";
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch(e){ status.textContent = "Excel download failed: " + e.message; }
    });
    document.addEventListener("sidmark-expense-reset", function(){
      ++generation; fileInput.value = ""; clear(); status.textContent = "";
    });
  });
}
