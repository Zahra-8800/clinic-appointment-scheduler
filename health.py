from flask import Flask, render_template, request, jsonify
import json, os, smtplib
from email.message import EmailMessage

app = Flask(__name__)

DATA_FILE = "appointments.json"

EMAIL_ADDRESS = "yourgmail@gmail.com"      # sender
EMAIL_PASSWORD = "YOUR_APP_PASSWORD"       # 16reqemli sifre


def read_appointments():
    if not os.path.exists(DATA_FILE):
        return []
    with open(DATA_FILE, "r") as f:
        return json.load(f)


def save_appointments(data):
    with open(DATA_FILE, "w") as f:
        json.dump(data, f, indent=4)


def send_confirmation_email(to_email, name, date, department):
    msg = EmailMessage()
    msg["Subject"] = "Appointment Confirmation 🏥"
    msg["From"] = EMAIL_ADDRESS
    msg["To"] = to_email

    msg.set_content(f"""
Hello {name},

✅ Your appointment has been successfully scheduled.

📅 Date: {date}
🏥 Department: {department}

Thank you for choosing our Health Center.
We look forward to seeing you!

Best regards,
Health Center Team
""")

    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as server:
        server.login(EMAIL_ADDRESS, EMAIL_PASSWORD)
        server.send_message(msg)


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/appointments", methods=["POST", "GET"])
def appointments():
    if request.method == "POST":
        appointment = request.json
        data = read_appointments()
        data.append(appointment)
        save_appointments(data)

        # SEND EMAIL
        send_confirmation_email(
            appointment["email"],
            appointment["name"],
            appointment["date"],
            appointment["department"]
        )

        return jsonify({"message": "Appointment saved & email sent!"})

    return jsonify(read_appointments())


if __name__ == "__main__":
    app.run(debug=True)
