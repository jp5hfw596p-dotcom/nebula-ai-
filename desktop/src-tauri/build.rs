use std::{fs, io::Cursor, path::Path};

fn main() {
    let icons_dir = Path::new("icons");
    fs::create_dir_all(icons_dir).expect("create icons directory");

    // Generate a small original ANNA app icon at build time so clean CI
    // checkouts have the platform assets required by Tauri.
    let width = 128u32;
    let height = 128u32;
    let mut rgba = Vec::with_capacity((width * height * 4) as usize);
    for y in 0..height {
        for x in 0..width {
            let dx = x as f32 - 64.0;
            let dy = y as f32 - 64.0;
            let radius = (dx * dx + dy * dy).sqrt();
            let ring = (radius - 43.0).abs() < 5.0;
            let cross = (dx.abs() < 5.0 && dy > -27.0 && dy < 29.0)
                || (dy.abs() < 5.0 && dx > -27.0 && dx < 29.0);
            let (r, g, b, a) = if ring || cross {
                (62, 226, 220, 255)
            } else if radius < 55.0 {
                (8, 18, 30, 255)
            } else {
                (0, 0, 0, 0)
            };
            rgba.extend_from_slice(&[r, g, b, a]);
        }
    }

    let mut png_bytes = Vec::new();
    {
        let mut encoder = png::Encoder::new(Cursor::new(&mut png_bytes), width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder.write_header().expect("write PNG header");
        writer.write_image_data(&rgba).expect("write PNG pixels");
    }

    fs::write(icons_dir.join("icon.png"), &png_bytes).expect("write PNG icon");

    // Windows ICO containing the same 128x128 PNG image.
    let mut ico = Vec::with_capacity(22 + png_bytes.len());
    ico.extend_from_slice(&0u16.to_le_bytes());
    ico.extend_from_slice(&1u16.to_le_bytes());
    ico.extend_from_slice(&1u16.to_le_bytes());
    ico.push(128);
    ico.push(128);
    ico.push(0);
    ico.push(0);
    ico.extend_from_slice(&1u16.to_le_bytes());
    ico.extend_from_slice(&32u16.to_le_bytes());
    ico.extend_from_slice(&(png_bytes.len() as u32).to_le_bytes());
    ico.extend_from_slice(&22u32.to_le_bytes());
    ico.extend_from_slice(&png_bytes);
    fs::write(icons_dir.join("icon.ico"), ico).expect("write ICO icon");

    println!("cargo:rerun-if-changed=build.rs");
    tauri_build::build()
}
