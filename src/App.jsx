
import "./App.css";
import { useState, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import jsPDF from "jspdf";

function App() {
  const [showPlanner, setShowPlanner] = useState(false);
  const [trip, setTrip] = useState(null);
  const [destination, setDestination] = useState("");
  const [budget, setBudget] = useState("");
  const [days, setDays] = useState("");
  const [travelType, setTravelType] = useState("");
  const [backendMessage, setBackendMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("http://127.0.0.1:5000/")
      .then((response) => response.json())
      .then((data) => setBackendMessage(data.message))
      .catch((error) => console.log("Backend Error:", error));
  }, []);

  // Handle browser Back and Forward buttons
  useEffect(() => {
    const handlePopState = (event) => {
      const plannerIsOpen = event.state?.planner === true;

      setShowPlanner(plannerIsOpen);

      if (!plannerIsOpen) {
        setTrip(null);
        window.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      } else {
        setTimeout(() => {
          document.getElementById("planner")?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 100);
      }
    };

    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  // Open planner only when travel card is clicked
  function openPlanner() {
    if (showPlanner) return;

    window.history.pushState(
      { planner: true },
      "",
      "#planner"
    );

    setShowPlanner(true);

    setTimeout(() => {
      document.getElementById("planner")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  }

  // Generate AI Trip
  async function generateTrip() {
    if (!destination || !budget || !days || !travelType) {
      alert("Please fill all details!");
      return;
    }

    if (Number(budget) <= 0 || Number(days) <= 0) {
      alert("Budget and days must be greater than zero!");
      return;
    }

    setLoading(true);
    setTrip(null);

    try {
      const response = await fetch(
        "http://127.0.0.1:5000/generate-trip",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            destination,
            budget,
            days,
            travelType,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Something went wrong");
      }

      setTrip(data);
    } catch (error) {
      alert("Error: " + error.message);
      console.log("Trip Error:", error);
    } finally {
      setLoading(false);
    }
  }

  // Professional PDF Download
  function downloadPDF() {
    if (!trip || !trip.itinerary) {
      alert("Please generate a trip first!");
      return;
    }

    const doc = new jsPDF("p", "mm", "a4");

    const pageWidth = 210;
    const pageHeight = 297;
    const margin = 18;
    const contentWidth = pageWidth - margin * 2;

    let y = 20;

    function checkPage(space = 12) {
      if (y + space > pageHeight - 22) {
        doc.addPage();
        y = 20;
      }
    }

    // PDF Header
    doc.setFillColor(25, 45, 65);
    doc.rect(0, 0, pageWidth, 57, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(25);
    doc.text("TravelAI", margin, 23);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("YOUR PERSONALIZED TRAVEL EXPERIENCE", margin, 33);

    doc.setFontSize(13);
    doc.setFont("helvetica", "bold");
    doc.text(`Destination: ${trip.destination}`, margin, 46);

    // Trip Details
    y = 70;

    doc.setTextColor(25, 45, 65);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("Your Trip Details", margin, y);

    y += 9;

    doc.setFillColor(239, 245, 250);
    doc.roundedRect(margin, y, contentWidth, 34, 3, 3, "F");

    const details = [
      `Destination: ${trip.destination}`,
      `Budget: INR ${trip.budget}`,
      `Duration: ${trip.days} Days`,
      `Travel Type: ${trip.travelType}`,
    ];

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(45, 55, 65);

    details.forEach((detail, index) => {
      doc.text(detail, margin + 6, y + 8 + index * 7);
    });

    y += 47;

    // Itinerary Content
    const content = trip.itinerary
      .replace(/\r/g, "")
      .split("\n");

    let tableHeader = false;

    content.forEach((rawLine) => {
      const line = rawLine.trim();

      if (!line || line === "---") return;

      // Markdown headings
      if (line.startsWith("#")) {
        const heading = line.replace(/^#{1,6}\s*/, "");

        checkPage(20);
        y += 4;

        doc.setFillColor(225, 237, 245);
        doc.roundedRect(
          margin,
          y - 5,
          contentWidth,
          11,
          2,
          2,
          "F"
        );

        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(25, 65, 95);

        doc.text(
          doc.splitTextToSize(heading, contentWidth - 8)[0],
          margin + 4,
          y + 2
        );

        y += 14;
        tableHeader = false;
        return;
      }

      // Markdown table separator
      if (/^\|?[\s|:-]+\|?$/.test(line)) {
        return;
      }

      // Markdown table rows
      if (line.startsWith("|")) {
        const cells = line
          .split("|")
          .map((cell) => cell.trim().replace(/₹/g, "INR "))
          .filter(Boolean);

        if (cells.length === 0) return;

        checkPage(12);

        const isHeader = !tableHeader;

        if (isHeader) {
          doc.setFillColor(25, 65, 95);
          doc.setTextColor(255, 255, 255);
          doc.setFont("helvetica", "bold");
          tableHeader = true;
        } else {
          const isTotal = cells[0].toLowerCase().includes("total");

          doc.setFillColor(
            isTotal ? 220 : 247,
            isTotal ? 240 : 249,
            isTotal ? 230 : 251
          );

          doc.setTextColor(40, 50, 60);
          doc.setFont("helvetica", isTotal ? "bold" : "normal");
        }

        doc.rect(margin, y - 5, contentWidth, 10, "F");
        doc.setFontSize(9);

        const left = cells[0] || "";
        const right = cells.slice(1).join(" ");

        doc.text(
          doc.splitTextToSize(left, 105)[0] || "",
          margin + 3,
          y + 1
        );

        doc.text(
          doc.splitTextToSize(right, 55)[0] || "",
          pageWidth - margin - 55,
          y + 1
        );

        y += 10;
        return;
      }

      // Paragraphs and bullet points
      const cleanLine = line
        .replace(/\*\*/g, "")
        .replace(/\*/g, "")
        .replace(/^[-*]\s+/, "• ")
        .replace(/^\d+\.\s+/, "• ")
        .replace(/₹/g, "INR ");

      const wrappedLines = doc.splitTextToSize(
        cleanLine,
        contentWidth
      );

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(65, 70, 80);

      wrappedLines.forEach((textLine) => {
        checkPage(7);
        doc.text(textLine, margin, y);
        y += 6;
      });

      y += 2;
    });

    // Footer and page numbers
    const totalPages = doc.internal.getNumberOfPages();

    for (let page = 1; page <= totalPages; page++) {
      doc.setPage(page);

      doc.setDrawColor(210, 220, 230);
      doc.line(margin, 282, pageWidth - margin, 282);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(120, 130, 140);

      doc.text(
        "TravelAI - Smart Travel Planning",
        margin,
        289
      );

      doc.text(
        `Page ${page} of ${totalPages}`,
        pageWidth - margin,
        289,
        { align: "right" }
      );
    }

    const fileName = `${trip.destination.replace(
      /[^a-z0-9]/gi,
      "-"
    )}-Travel-Plan.pdf`;

    doc.save(fileName);
  }

  return (
    <div className="app">

      {/* Navigation */}
      <nav className="navbar">
        <h2 className="logo">✈ TravelAI</h2>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#about">About</a>
        </div>

        <span className="nav-button">
          AI Travel Planner
        </span>
      </nav>

      {/* Hero Section */}
      <section className="hero" id="home">

        <div className="hero-content">

          <span className="hero-tag">
            ✨ YOUR PERSONAL AI TRAVEL ASSISTANT
          </span>

          <h1>
            Explore The World,
            <br />
            <span>One Trip At A Time.</span>
          </h1>

          <p className="description">
            Discover amazing destinations and create your perfect
            travel itinerary with the power of Artificial Intelligence.
          </p>

          <div className="hero-stats">

            <div>
              <h3>AI Powered</h3>
              <p>Smart Planning</p>
            </div>

            <div>
              <h3>Easy</h3>
              <p>Trip Creation</p>
            </div>

            <div>
              <h3>Personal</h3>
              <p>Your Preferences</p>
            </div>

          </div>
        </div>

        {/* Clickable Travel Card */}
        <button
          type="button"
          className="hero-image"
          onClick={openPlanner}
          aria-label="Click to plan your next adventure"
          title="Click to plan your next adventure"
        >
          <div className="image-overlay">
            <span>🌍</span>
            <h3>Your Next Adventure</h3>
            <p>Starts Right Here</p>
            <small>Click to Plan Your Trip →</small>
          </div>
        </button>

      </section>

      {/* Planner - Visible only after card click */}
      {showPlanner && (
        <section className="planner" id="planner">

          <div className="section-heading">
            <span>SMART TRAVEL PLANNING</span>
            <h2>Plan Your Dream Trip 🌍</h2>
            <p>
              Tell us your preferences. Let AI create a journey
              made just for you.
            </p>
          </div>

          <div className="trip-form">

            <div className="form-group">
              <label>📍 Destination</label>
              <input
                type="text"
                placeholder="Where do you want to go?"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>💰 Travel Budget (₹)</label>
              <input
                type="number"
                placeholder="Enter your budget"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>📅 Number of Days</label>
              <input
                type="number"
                placeholder="How many days?"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>✈ Travel Type</label>
              <select
                value={travelType}
                onChange={(e) => setTravelType(e.target.value)}
              >
                <option value="">Select travel type</option>
                <option value="Adventure">Adventure</option>
                <option value="Family Trip">Family Trip</option>
                <option value="Romantic">Romantic</option>
                <option value="Solo Travel">Solo Travel</option>
              </select>
            </div>

            <button
              className="generate"
              onClick={generateTrip}
              disabled={loading}
            >
              {loading
                ? "⏳ Creating Your Journey..."
                : "✨ Generate My Trip"}
            </button>

            {loading && (
              <p className="loading-message">
                AI is preparing your personalized travel itinerary.
                Please wait...
              </p>
            )}

          </div>

          {/* Generated Trip */}
          {trip && (
            <div className="trip-result">

              <div className="result-heading">
                <span>YOUR PERSONALIZED JOURNEY</span>
                <h2>🎉 Your AI Travel Itinerary</h2>
                <p>Your next adventure is ready!</p>
              </div>

              <div className="trip-details">

                <div className="detail-card">
                  <span>📍</span>
                  <p>Destination</p>
                  <h3>{trip.destination}</h3>
                </div>

                <div className="detail-card">
                  <span>💰</span>
                  <p>Budget</p>
                  <h3>₹{trip.budget}</h3>
                </div>

                <div className="detail-card">
                  <span>📅</span>
                  <p>Duration</p>
                  <h3>{trip.days} Days</h3>
                </div>

                <div className="detail-card">
                  <span>🧳</span>
                  <p>Travel Type</p>
                  <h3>{trip.travelType}</h3>
                </div>

              </div>

              <div className="itinerary">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {trip.itinerary}
                </ReactMarkdown>
              </div>

              <div className="download-section">
                <button
                  className="generate"
                  onClick={downloadPDF}
                >
                  📄 Download Professional PDF
                </button>
              </div>

            </div>
          )}

        </section>
      )}

      {/* About Section */}
      <section className="about" id="about">
        <span>ABOUT TRAVELAI</span>
        <h2>Travel Smarter. Explore More.</h2>
        <p>
          TravelAI uses Artificial Intelligence to help travelers
          plan personalized journeys based on their destination,
          budget, duration and travel preferences.
        </p>
      </section>

      {/* Footer */}
      <footer className="footer">
        <h2>✈ TravelAI</h2>
        <p>Making every journey smarter and easier.</p>

        <p className="backend-status">
          {backendMessage || "Connecting to AI Planner..."}
        </p>

        <p>© 2026 TravelAI. All Rights Reserved.</p>
      </footer>

    </div>
  );
}

export default App;