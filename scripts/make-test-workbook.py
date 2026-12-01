"""Builds seed/sample-data/Bhargava_50_Students_TEST.xlsx from the sample workbook for the live E2E tests.

Same data, but nothing can touch the real records: Student IDs BJC-2027-JEE-00NN -> BJC-TEST-10NN and NEET-00NN ->
BJC-TEST-20NN, application numbers TEST27-…, transaction IDs TXN-TEST-…, receipts TEST/RCPT/…, student names
"Test …", and every phone number starts with 6 instead of 9 (so test records never link to the sample parents).
Usage: python scripts/make-test-workbook.py
"""
import re
import sys
import openpyxl

SRC = "seed/sample-data/Bhargava_50_Students_Complete.xlsx"
OUT = "seed/sample-data/Bhargava_50_Students_TEST.xlsx"
ID = re.compile(r"BJC-2027-(JEE|NEET)-00(\d\d)")
PHONE = re.compile(r"^9\d{9}$")

def new_id(m):
    return f"BJC-TEST-{'1' if m.group(1) == 'JEE' else '2'}0{m.group(2)}"

# values, not formulas: openpyxl does not recalculate, so formula cells would lose their results on save
wb = openpyxl.load_workbook(SRC, data_only=True)
for ws in wb.worksheets:
    if ws.title in ("Original Data", "Empty Cells Report"):
        continue
    header = [str(c.value or "") for c in ws[1]]
    for row in ws.iter_rows(min_row=2):
        for cell, h in zip(row, header):
            v = cell.value
            if not isinstance(v, str):
                if isinstance(v, int) and PHONE.match(str(v)) and ("Mobile" in h or "Number" in h and "Contact" in h):
                    cell.value = int("6" + str(v)[1:])
                continue
            v2 = ID.sub(new_id, v)
            v2 = re.sub(r"^BJC27-", "TEST27-", v2)
            v2 = re.sub(r"^TXN-2026-", "TXN-TEST-", v2)
            v2 = re.sub(r"^BJC/RCPT/2026/", "TEST/RCPT/2026/", v2)
            if ("Mobile" in h or h == "Emergency Contact Number") and PHONE.match(v2):
                v2 = "6" + v2[1:]
            if h == "Student Name" and not v2.startswith(("Test ", "=")):
                v2 = "Test " + v2
            cell.value = v2
wb.save(OUT)
print("written", OUT)
