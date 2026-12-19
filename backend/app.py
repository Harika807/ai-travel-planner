
from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
from google import genai
import os
import time
import re

load_dotenv()

app = Flask(__name__)
CORS(app)

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY")
)


# Fix Expense Table Formatting
def fix_expense_table(text):
    text = text.replace("\\|", "|")

    start = text.find("Expense Category")
    total = text.find("TOTAL ESTIMATED COST", start)

    if start == -1 or total == -1:
        return text

    try:
        line_start = text.rfind("\n", 0, start) + 1

        parts = [
            p.strip()
            for p in text[line_start:].split("|")
            if p.strip()
        ]

        header_index = next(
            i for i, p in enumerate(parts)
            if p == "Expense Category"
        )

        total_index = next(
            i for i, p in enumerate(parts)
            if "TOTAL ESTIMATED COST" in p
        )

        data = parts[header_index + 4:total_index + 2]

        rows = [
            "| Expense Category | Estimated Cost |",
            "|---|---:|"
        ]

        for i in range(0, len(data) - 1, 2):
            rows.append(f"| {data[i]} | {data[i + 1]} |")

        corrected_table = "\n".join(rows)

        total_amount = parts[total_index + 1]
        amount_position = text.find(total_amount, total)

        if amount_position == -1:
            return text

        end = text.find("|", amount_position + len(total_amount))

        if end == -1:
            end = amount_position + len(total_amount)
        else:
            end += 1

        return text[:line_start] + corrected_table + text[end:]

    except (IndexError, StopIteration):
        return text


@app.route("/")
def home():
    return jsonify({
        "message": "AI Travel Planner Backend is Running!"
    })


@app.route("/generate-trip", methods=["POST"])
def generate_trip():
    try:
        data = request.get_json()

        destination = data.get("destination")
        budget = data.get("budget")
        days = data.get("days")
        travel_type = data.get("travelType")

        if not all([destination, budget, days, travel_type]):
            return jsonify({
                "error": "Please provide all trip details"
            }), 400

        budget = float(budget)
        days = int(days)

        if budget <= 0 or days <= 0:
            return jsonify({
                "error": "Budget and days must be greater than zero."
            }), 400

        prompt = f"""
You are a professional AI travel planner.

Create a detailed travel itinerary using these inputs.

Destination: {destination}
Total Budget: ₹{budget}
Trip Duration: {days} days
Travel Type: {travel_type}

STRICT RULES:
1. Create EXACTLY {days} days.
2. Include Day 1 to Day {days} only.
3. TOTAL estimated expenses MUST NOT exceed ₹{budget}.
4. Follow the selected travel type: {travel_type}.
5. Do not invent confirmed bookings or prices.
6. Show realistic estimated expenses.
7. Add all expense categories correctly.
8. Never multiply or misread the user's budget.
9. Use Indian Rupees (₹).

Include these sections:

1. TRIP OVERVIEW

2. DAY-WISE TRAVEL PLAN

3. FAMOUS TOURIST PLACES

4. FOOD SUGGESTIONS

5. EXPENSE BREAKDOWN

Create a valid Markdown table with every row on a separate line.

| Expense Category | Estimated Cost |
|---|---:|
| Accommodation | ₹ amount |
| Food | ₹ amount |
| Transportation | ₹ amount |
| Activities | ₹ amount |
| Other Expenses | ₹ amount |
| **TOTAL ESTIMATED COST** | **₹ amount** |

IMPORTANT:
- Never use backslashes before pipe symbols.
- Do not put all table rows on one line.
- All expense amounts must add up correctly.
- Total must not exceed ₹{budget}.
- Keep the estimated cost within the given budget.

6. TRAVEL TIPS

Make the itinerary practical, clear and attractive.
"""

        response = None

        for attempt in range(3):
            try:
                response = client.models.generate_content(
                    model="gemini-3.5-flash-lite",
                    contents=prompt
                )
                break

            except Exception as e:
                if "503" in str(e) and attempt < 2:
                    print("Gemini busy. Retrying...")
                    time.sleep(5)
                else:
                    raise

        if response is None or not response.text:
            return jsonify({
                "error": "AI could not generate itinerary. Please try again."
            }), 500

        itinerary = fix_expense_table(response.text)

        # Check generated total against user's budget
        total_match = re.search(
            r"TOTAL ESTIMATED COST\*\*.*?₹\s*([\d,]+(?:\.\d+)?)",
            itinerary,
            re.IGNORECASE
        )

        if total_match:
            generated_total = float(
                total_match.group(1).replace(",", "")
            )

            if generated_total > budget:
                return jsonify({
                    "error": (
                        "Generated expenses exceed your budget. "
                        "Please generate the trip again."
                    )
                }), 400

        return jsonify({
            "destination": destination,
            "budget": budget,
            "days": days,
            "travelType": travel_type,
            "itinerary": itinerary
        })

    except Exception as e:
        print("ERROR:", str(e))

        return jsonify({
            "error": str(e)
        }), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
