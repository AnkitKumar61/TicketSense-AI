---
name: TicketSense AI
colors:
  primary: "#6050CE"
  ink: "#1B2238"
  muted: "#606B80"
  line: "#E1E5ED"
  navigation: "#192138"
  selected: "#F0EFFE"
  surface: "#FFFFFF"
  review: "#FFF1D9"
typography:
  body:
    fontFamily: Inter Variable
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  heading:
    fontFamily: Inter Variable
    fontSize: 25px
    fontWeight: 620
    letterSpacing: -0.035em
rounded:
  control: 8px
  panel: 14px
spacing:
  gutter: 20px
  reading: 28px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    height: 40px
---

# TicketSense AI

## Overview

The agent should be able to read the customer's evidence, compare the predicted category and correct the route in one view. The visual emphasis follows that task.

## Colors

Use navy for persistent navigation, violet for selection and actions, and amber for reviews that need human attention. Pair color with text, especially for urgency and ticket state.

## Typography

Inter uses tabular numbers for counts, timestamps, scores and the confusion matrix. Allow ticket subjects to wrap inside the reading pane and truncate only the list preview.

## Layout

A 72px navigation rail anchors the queue and conversation. The classification panel becomes a dialog at 1120px. At 820px and below, the queue and conversation become separate views and the rail moves below the content. Keep the reply composer available while the conversation scrolls.

## Components

Keep model confidence and the editable routing category distinct. Show the original prediction after correction. Reuse the same controls for customer messages and agent replies. Place validation messages near the action and use notifications for server outcomes.
