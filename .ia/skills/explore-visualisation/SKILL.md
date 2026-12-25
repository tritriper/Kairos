---
name: explore-visualisation
description: Explores and compares ways to show many opportunities at once in space and time (the 3D space-time view), with a designer, a tester and a judge who challenge each other. Use before building or changing that view.
---

# Explore a visualisation

Goal and leads: last section of `.ia/context/specification.md`. This view must let a human take in at a glance what a
machine reads in a database: **what can I do, how far away, and when**.

## Three roles, separate contexts

| Role     | Does                                                                                                 |
|----------|------------------------------------------------------------------------------------------------------|
| Designer | makes several really different prototypes, not variants of one idea                                  |
| Tester   | runs each on a phone-size screen: touch, speed with hundreds of points, colour blindness, sunlight   |
| Judge    | sees only screenshots and short recordings, without explanation, and says what they understand       |

## Loop

1. The designer looks at what exists elsewhere, then makes at least three prototypes on the same data set.
2. The judge answers the same questions on each, from the picture alone: what stands out, what is nearest, what is on
   Saturday, what is rare? Wrong, slow and "cannot tell" answers count against the prototype.
3. The tester reports what breaks. The judge and the tester say what they would remove first.
4. The designer answers with a new version, or defends the choice with a proof. Two or three rounds, then stop.
5. Always compare with the plain list and the map: a view that answers no question faster than them is dropped.

An agent's eye is not a human's: end with two or three prototypes the maintainer can handle on his own phone, one
sentence on each, and a recommendation. He chooses.

Prototypes use invented data here, or real data on the server, never real data in this repository.
