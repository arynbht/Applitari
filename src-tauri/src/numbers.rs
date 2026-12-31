//! The same answers as src/domain/numbers.ts, for the installed app's database.

use regex::Regex;
use std::sync::LazyLock;

static TOKEN: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"[a-z]*[0-9][0-9,]*(?:\.[0-9]+)?(?:\s?%|\s?per ?cent|\s?(?:thousand|million|billion)|[a-z]*)|[a-z]+")
        .expect("the pattern is fixed")
});

fn word(token: &str) -> Option<&'static str> {
    Some(match token {
        "two" => "2",
        "three" => "3",
        "four" => "4",
        "five" => "5",
        "six" => "6",
        "seven" => "7",
        "eight" => "8",
        "nine" => "9",
        "ten" => "10",
        "eleven" => "11",
        "twelve" | "dozen" => "12",
        "fifteen" => "15",
        "twenty" => "20",
        "thirty" => "30",
        "forty" => "40",
        "fifty" => "50",
        "sixty" => "60",
        "seventy" => "70",
        "eighty" => "80",
        "ninety" => "90",
        "hundred" | "hundreds" => "100",
        "thousand" | "thousands" => "1000",
        "million" | "millions" => "1000000",
        "billion" => "1000000000",
        "half" | "halved" | "halving" => "half",
        "twice" | "double" | "doubled" | "doubling" => "2x",
        "triple" | "tripled" | "tripling" => "3x",
        _ => return None,
    })
}

fn read(token: &str) -> Option<String> {
    if !token.contains(|c: char| c.is_ascii_digit()) {
        return word(token).map(str::to_owned);
    }
    if token.starts_with(|c: char| c.is_ascii_lowercase()) {
        return None;
    }
    let end = token
        .find(|c: char| !c.is_ascii_digit() && c != ',' && c != '.')
        .unwrap_or(token.len());
    let amount: f64 = token[..end].replace(',', "").parse().ok()?;
    let tail = token[end..].trim();
    let times = match tail {
        "k" | "thousand" => 1e3,
        "m" | "million" => 1e6,
        "b" | "bn" | "billion" => 1e9,
        _ => 1.0,
    };
    let value = (amount * times * 100.0).round() / 100.0;
    Some(match tail {
        "x" => format!("{value}x"),
        t if t == "%" || t.starts_with("per") => format!("{value}%"),
        _ => format!("{value}"),
    })
}

pub fn numbers_in(text: &str) -> Vec<String> {
    let lower = text.to_lowercase();
    let mut found: Vec<String> = Vec::new();
    for n in TOKEN.find_iter(&lower).filter_map(|t| read(t.as_str())) {
        if !found.contains(&n) {
            found.push(n);
        }
    }
    found
}

pub fn claims_in(text: &str) -> Vec<String> {
    let mut found = numbers_in(text);
    found.retain(|n| {
        if n == "half" || n.ends_with('%') || n.ends_with('x') {
            return true;
        }
        let value: f64 = n.parse().unwrap_or(0.0);
        value >= 10.0 && !(value.fract() == 0.0 && (1900.0..=2099.0).contains(&value))
    });
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(serde::Deserialize)]
    struct Case {
        text: String,
        numbers: Vec<String>,
        claims: Vec<String>,
    }

    #[test]
    fn agrees_with_the_typescript_side() {
        let cases: Vec<Case> =
            serde_json::from_str(include_str!("../../migrations/number-cases.json")).unwrap();
        for case in cases {
            assert_eq!(numbers_in(&case.text), case.numbers, "{}", case.text);
            assert_eq!(claims_in(&case.text), case.claims, "{}", case.text);
        }
    }
}
