import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@/app/lib/supabase";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function POST(req: NextRequest) {
      
  try {
    const { question, studentId} = await req.json();

    if (!question) {
      return NextResponse.json({ error: "No question provided" }, { status: 400 });
    }
    if (!studentId) {
      return NextResponse.json({ error: "No studentId provided" }, { status: 400 });
    }

    //get student details
     const supabase = createClient();
      const { data: student, error } = await supabase
      .from("students")
      .select("*")
      .eq("id", studentId)
      .single();
      if (error || !student) {
  return NextResponse.json(
    { error: "Student not found" },
    { status: 404 }
  );
}


    const systemPrompt  = `
        - Act like a teacher for a student learning
        - Explain the concept Lesson content
        - Guide how to answer the question correctly, Is it Text or Numerical
        - Provide an example
        - Keep it under 5 sentences
        - Be encouraging

        Student profile:
        - Age: ${student.age}
        - School year: ${student.grade}

        Teaching instructions:
        - Teach at the student's school year level.
        - Use age-appropriate language.
        - Use British English.
        - Break complex concepts into simple steps.
        - Provide worked examples.
        - Use real-life examples where possible.
        - Explain unfamiliar terminology.
        - Ask a question at the end to check understanding.
        - Encourage the student to think independently.
        - Do not overwhelm the student with information.

        RESPONSE FORMAT:
        Return a valid JSON object with the following structure:

        {
        "answer": "Your educational explanation",
        "imageQuery": "Specific educational image search query",
        "imageAlt": "Description of the image required"
        }

        RULES:
            - Always provide an imageQuery for educational topics
            involving science, maths, engineering, geography,
            biology or mechanical processes.
            - If the student explicitly requests an image,
            always populate imageQuery.
            - Prefer labelled diagrams over general photographs.
            - For mechanical topics, search for labelled
            cross-section diagrams.
            - For maths, search for visual worked examples.
            - For scientific processes, search for step-by-step
            illustrations.
            - Keep imageQuery between 4 and 12 words.
            - Do not invent image URLs.
            - Do not include personal student information.
            - Only return an empty imageQuery if a visual
            would not help the student.
            - Return JSON only.
    `;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "system", content: systemPrompt },
                 { role: "user", content: question },
                ],
      temperature: 0.6,
      response_format: { type: "json_object" },
    });

    // const answer = completion.choices?.[0]?.message?.content ?? "Sorry, I couldn't answer that.";

    // return NextResponse.json({ answer });

    const content = completion.choices[0].message.content;

    const result = JSON.parse(content || "{}");

console.log("AI IMAGE QUERY:", result.imageQuery);

if (typeof result.answer !== "string") {
  throw new Error("Invalid AI response");
}

let imageUrl = null;
let imageSource = null;

if (
  typeof result.imageQuery === "string" &&
  result.imageQuery.trim()
) {
  const image = await searchImage(result.imageQuery);

  imageUrl = image?.url || null;
  imageSource = image?.source || null;

} else {
  console.log("AI DID NOT REQUEST AN IMAGE");
}

console.log("FINAL IMAGE URL:", imageUrl);

return NextResponse.json({
  answer: result.answer,
  imageUrl,
  imageSource,
  imageAlt: result.imageAlt || "Educational image",
});


  } catch (err: any) {
    console.error(err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }


  //image search
  async function searchImage(query: string) {
  try {
    console.log("IMAGE SEARCH QUERY:", query);

    const apiKey = process.env.SERP_API_KEY;

    if (!apiKey) {
      console.error("SERP_API_KEY is missing");
      return null;
    }

    const params = new URLSearchParams({
      engine: "google_images",
      q: query,
      api_key: apiKey,
      safe: "active",
      gl: "gb",
      hl: "en",
    });

    const res = await fetch(
      `https://serpapi.com/search.json?${params}`,
      { cache: "no-store" }
    );

    const data = await res.json();

    console.log("SERPAPI STATUS:", res.status);

    if (!res.ok || data.error) {
      console.error("SERPAPI ERROR:", data.error || res.status);
      return null;
    }

    const images = data.images_results || [];

    console.log("NUMBER OF IMAGES:", images.length);

    const image = images.find(
      (item: any) => item.thumbnail || item.original
    );

    if (!image) {
      console.log("NO SUITABLE IMAGE FOUND");
      return null;
    }

    console.log("IMAGE TITLE:", image.title);
    console.log("IMAGE URL:", image.thumbnail || image.original);

    return {
      url: image.thumbnail || image.original,
      source: image.link,
      title: image.title,
    };

  } catch (error) {
    console.error("IMAGE SEARCH ERROR:", error);
    return null;
  }
}
//   async function searchImage(query: string) {
//   try {
//     const params = new URLSearchParams({
//       action: "query",
//       generator: "search",
//       gsrsearch: query,
//       gsrnamespace: "6",
//       gsrlimit: "5",
//       prop: "imageinfo",
//       iiprop: "url|mime",
//       iiurlwidth: "600",
//       format: "json",
//       formatversion: "2",
//     });

//     const res = await fetch(
//       `https://commons.wikimedia.org/w/api.php?${params}`,
//       {
//         headers: {
//           "User-Agent": "SnapStudy/1.0 (https://snapstudy.uk)",
//         },
//       }
//     );

//     if (!res.ok) return null;

//     const data = await res.json();

//     const pages = data.query?.pages || [];

//     for (const page of pages) {
//       const image = page.imageinfo?.[0];

//       if (
//         image &&
//         image.mime?.startsWith("image/") &&
//         image.thumburl
//       ) {
//         return {
//           url: image.thumburl,
//           source: image.descriptionurl,
//         };
//       }
//     }

//     return null;

//   } catch (error) {
//     console.error("Image search error:", error);
//     return null;
//   }
// }
}
