# GRE Quant Logger — Free Version

**GRE Quant Pro · Aditya Goenka** · datamisexperts@gmail.com

A free GRE Quant practice tool with 629 Easy/Medium questions across 24 subtopics and up to 20 questions per session.

🔗 **Live app:** https://grequantpro.com/gre_practice_logger_free.html  
💰 **Upgrade to Pro:** https://grequantpro.com/#plans

## What's Included (Free)
- Practice from the free bank: 24 subtopics across 8 topics
- Easy and Medium difficulty only
- Up to 20 questions per session
- Practice Mode with instant feedback
- Manual Session Logger

## Upgrade to Pro (₹999 one-time)
- All 95 subtopics across 8 topics
- All 4 difficulty levels including Hard + Extreme Hard
- Unlimited questions per session
- Exam Mode with full timed analysis
- My Progress dashboard

## File Structure
```
site root
├── gre_practice_logger_free.html   ← Main app
├── pricing.html                    ← Sales page
└── bank/
    ├── index.json                  ← Bank manifest
    └── arithmetic/
        ├── percentages.json
        └── fractions_decimals.json
```

## Running Locally
```bash
python3 -m http.server 8080
# Open http://localhost:8080/gre_practice_logger_free.html
```
Note: fetch() requires a server — file:// URLs won't work.
