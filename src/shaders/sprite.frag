precision mediump float;

#ifdef DRAW_MODE_silhouette
uniform vec4 u_silhouetteColor;
#else // DRAW_MODE_silhouette
# ifdef ENABLE_color
uniform float u_color;
# endif // ENABLE_color
# ifdef ENABLE_brightness
uniform float u_brightness;
# endif // ENABLE_brightness
#endif // DRAW_MODE_silhouette

#ifdef DRAW_MODE_colorMask
uniform vec3 u_colorMask;
uniform float u_colorMaskTolerance;
#endif // DRAW_MODE_colorMask

#ifdef ENABLE_fisheye
uniform float u_fisheye;
#endif // ENABLE_fisheye
#ifdef ENABLE_whirl
uniform float u_whirl;
#endif // ENABLE_whirl
#ifdef ENABLE_pixelate
uniform float u_pixelate;
uniform vec2 u_skinSize;
#endif // ENABLE_pixelate
#ifdef ENABLE_mosaic
uniform float u_mosaic;
#endif // ENABLE_mosaic
#ifdef ENABLE_ghost
uniform float u_ghost;
#endif // ENABLE_ghost

#ifdef ENABLE_lit
// Lighting (see lighting/LightingPipeline.js, ported from Turbo-IDE G3 Advanced Studio).
uniform sampler2D u_litLight;  // rgb: light arriving here, from every light
uniform sampler2D u_litDir;    // xyz: sum of luminance x direction toward each light; w: sum of luminance
uniform vec2 u_litViewport;    // framebuffer size, pixels
uniform vec3 u_litAmbient;
uniform vec3 u_litSky;         // added to edges facing up, taken from edges facing down
uniform vec3 u_litSun;         // sun / moon colour x intensity: the same everywhere
uniform vec3 u_litSunDir;      // unit vector toward it
uniform float u_litSpecular;
uniform vec4 u_litParams;      // receive (0-1), relief, emission, relief width in pixels
uniform float u_litLocal;      // how much of the nearby lights reach this sprite (0-1)
uniform sampler2D u_litShadowed; // the same light as u_litLight, with shadows
uniform sampler2D u_litSunMask;  // r: how much of the sun is hidden
uniform float u_litSunShadow;  // 1 if the sun mask was drawn this frame
uniform float u_litShadow;     // 0 no shadows, 1 per pixel, 2 one value for the whole sprite
uniform vec2 u_litCenter;      // the sprite's centre in the framebuffer, for 2
uniform float u_litBack;       // 1 if it lies on the surface, so floating objects shadow it too
uniform float u_litUpright;    // 1 if it stands on the ground in an oblique view
uniform float u_litLift;       // how far behind its lowest line an upright sprite takes its light, pixels
uniform vec3 u_litUp;          // which way the sky is, in the sprite's own frame
uniform sampler2D u_litNormal; // its costume's normal map (a flat 1x1 when it has none)
uniform float u_litNormalOn;   // how strongly the normal map bends the light; 0 without one
uniform float u_litNormalFlip; // -1 for maps whose green points down
varying vec2 v_litAxisU;
varying vec2 v_litAxisV;
varying vec2 v_litUv;
varying float v_litBase;
// Height of a (premultiplied) texel for the relief: its coverage, plus its brightness.
const vec4 kLitHeight = vec4(0.2126 * 0.9, 0.7152 * 0.9, 0.0722 * 0.9, 0.55);
#endif

#ifdef DRAW_MODE_line
varying vec4 v_lineColor;
varying float v_lineThickness;
varying float v_lineLength;
#endif // DRAW_MODE_line

#ifdef DRAW_MODE_background
uniform vec4 u_backgroundColor;
#endif // DRAW_MODE_background

uniform sampler2D u_skin;

#ifndef DRAW_MODE_background
varying vec2 v_texCoord;
#endif

// Add this to divisors to prevent division by 0, which results in NaNs propagating through calculations.
// Smaller values can cause problems on some mobile devices.
const float epsilon = 1e-3;

#if !defined(DRAW_MODE_silhouette) && (defined(ENABLE_color))
// Branchless color conversions based on code from:
// http://www.chilliant.com/rgb2hsv.html by Ian Taylor
// Based in part on work by Sam Hocevar and Emil Persson
// See also: https://en.wikipedia.org/wiki/HSL_and_HSV#Formal_derivation


// Convert an RGB color to Hue, Saturation, and Value.
// All components of input and output are expected to be in the [0,1] range.
vec3 convertRGB2HSV(vec3 rgb)
{
	// Hue calculation has 3 cases, depending on which RGB component is largest, and one of those cases involves a "mod"
	// operation. In order to avoid that "mod" we split the M==R case in two: one for G<B and one for B>G. The B>G case
	// will be calculated in the negative and fed through abs() in the hue calculation at the end.
	// See also: https://en.wikipedia.org/wiki/HSL_and_HSV#Hue_and_chroma
	const vec4 hueOffsets = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);

	// temp1.xy = sort B & G (largest first)
	// temp1.z = the hue offset we'll use if it turns out that R is the largest component (M==R)
	// temp1.w = the hue offset we'll use if it turns out that R is not the largest component (M==G or M==B)
	vec4 temp1 = rgb.b > rgb.g ? vec4(rgb.bg, hueOffsets.wz) : vec4(rgb.gb, hueOffsets.xy);

	// temp2.x = the largest component of RGB ("M" / "Max")
	// temp2.yw = the smaller components of RGB, ordered for the hue calculation (not necessarily sorted by magnitude!)
	// temp2.z = the hue offset we'll use in the hue calculation
	vec4 temp2 = rgb.r > temp1.x ? vec4(rgb.r, temp1.yzx) : vec4(temp1.xyw, rgb.r);

	// m = the smallest component of RGB ("min")
	float m = min(temp2.y, temp2.w);

	// Chroma = M - m
	float C = temp2.x - m;

	// Value = M
	float V = temp2.x;

	return vec3(
		abs(temp2.z + (temp2.w - temp2.y) / (6.0 * C + epsilon)), // Hue
		C / (temp2.x + epsilon), // Saturation
		V); // Value
}

vec3 convertHue2RGB(float hue)
{
	float r = abs(hue * 6.0 - 3.0) - 1.0;
	float g = 2.0 - abs(hue * 6.0 - 2.0);
	float b = 2.0 - abs(hue * 6.0 - 4.0);
	return clamp(vec3(r, g, b), 0.0, 1.0);
}

vec3 convertHSV2RGB(vec3 hsv)
{
	vec3 rgb = convertHue2RGB(hsv.x);
	float c = hsv.z * hsv.y;
	return rgb * c + hsv.z - c;
}
#endif // !defined(DRAW_MODE_silhouette) && (defined(ENABLE_color))

const vec2 kCenter = vec2(0.5, 0.5);

void main()
{
	#if !(defined(DRAW_MODE_line) || defined(DRAW_MODE_background))
	vec2 texcoord0 = v_texCoord;

	#ifdef ENABLE_mosaic
	texcoord0 = fract(u_mosaic * texcoord0);
	#endif // ENABLE_mosaic

	#ifdef ENABLE_pixelate
	{
		// TODO: clean up "pixel" edges
		vec2 pixelTexelSize = u_skinSize / u_pixelate;
		texcoord0 = (floor(texcoord0 * pixelTexelSize) + kCenter) / pixelTexelSize;
	}
	#endif // ENABLE_pixelate

	#ifdef ENABLE_whirl
	{
		const float kRadius = 0.5;
		vec2 offset = texcoord0 - kCenter;
		float offsetMagnitude = length(offset);
		float whirlFactor = max(1.0 - (offsetMagnitude / kRadius), 0.0);
		float whirlActual = u_whirl * whirlFactor * whirlFactor;
		float sinWhirl = sin(whirlActual);
		float cosWhirl = cos(whirlActual);
		mat2 rotationMatrix = mat2(
			cosWhirl, -sinWhirl,
			sinWhirl, cosWhirl
		);

		texcoord0 = rotationMatrix * offset + kCenter;
	}
	#endif // ENABLE_whirl

	#ifdef ENABLE_fisheye
	{
		vec2 vec = (texcoord0 - kCenter) / kCenter;
		float vecLength = length(vec);
		float r = pow(min(vecLength, 1.0), u_fisheye) * max(1.0, vecLength);
		vec2 unit = vec / vecLength;

		texcoord0 = kCenter + r * unit * kCenter;
	}
	#endif // ENABLE_fisheye

	gl_FragColor = texture2D(u_skin, texcoord0);

	#if defined(ENABLE_color) || defined(ENABLE_brightness)
	// Divide premultiplied alpha values for proper color processing
	// Add epsilon to avoid dividing by 0 for fully transparent pixels
	gl_FragColor.rgb = clamp(gl_FragColor.rgb / (gl_FragColor.a + epsilon), 0.0, 1.0);

	#ifdef ENABLE_color
	{
		vec3 hsv = convertRGB2HSV(gl_FragColor.xyz);

		// this code forces grayscale values to be slightly saturated
		// so that some slight change of hue will be visible
		const float minLightness = 0.11 / 2.0;
		const float minSaturation = 0.09;
		if (hsv.z < minLightness) hsv = vec3(0.0, 1.0, minLightness);
		else if (hsv.y < minSaturation) hsv = vec3(0.0, minSaturation, hsv.z);

		hsv.x = mod(hsv.x + u_color, 1.0);
		if (hsv.x < 0.0) hsv.x += 1.0;

		gl_FragColor.rgb = convertHSV2RGB(hsv);
	}
	#endif // ENABLE_color

	#ifdef ENABLE_brightness
	gl_FragColor.rgb = clamp(gl_FragColor.rgb + vec3(u_brightness), vec3(0), vec3(1));
	#endif // ENABLE_brightness

	// Re-multiply color values
	gl_FragColor.rgb *= gl_FragColor.a + epsilon;

	#endif // defined(ENABLE_color) || defined(ENABLE_brightness)

	#ifdef ENABLE_lit
	{
		// Relief: the sprite is treated as a surface whose height is its coverage plus its own
		// brightness, so light from the side catches the edges that face it: the outline, and
		// inside it every bright shape against a darker one (a brick against its mortar).
		vec3 litNormal = vec3(0.0, 0.0, 1.0);
		float litBevel = u_litParams.w;
		if (u_litNormalOn > 0.001) {
			// A normal map: x along the costume's width, y up it, z out of it -- turned onto the
			// screen with the costume, so a flipped or rotated sprite is lit the right way round.
			vec3 litMap = texture2D(u_litNormal, v_litUv).rgb * 2.0 - 1.0;
			vec2 litRight = v_litAxisU / max(length(v_litAxisU), 1e-3);
			vec2 litUpward = -v_litAxisV / max(length(v_litAxisV), 1e-3);
			vec2 litXY = (litMap.x * litRight + litMap.y * u_litNormalFlip * litUpward) * u_litNormalOn * u_litParams.y;
			litNormal = normalize(vec3(litXY, max(litMap.z, 0.05)));
		} else if (u_litParams.y > 0.001 && litBevel > 0.5) {
			float litLenU = max(length(v_litAxisU), 1e-3);
			float litLenV = max(length(v_litAxisV), 1e-3);
			vec2 litDirU = v_litAxisU / litLenU;
			vec2 litDirV = v_litAxisV / litLenV;
			vec2 litSlope = vec2(0.0);
			for (int i = 0; i < 2; i++) {
				// A wide soft shoulder from the outline alone, and a tight rim that also follows the
				// costume's own light and dark. Brightness only at the tight radius: at the wide one
				// every small dark detail (a nail, a seam) would echo as a ghost a few pixels away.
				float litReach = i == 0 ? litBevel : litBevel * 0.3;
				vec4 litWeights = i == 0 ? vec4(0.0, 0.0, 0.0, 1.0) : kLitHeight;
				vec2 litDu = vec2(litReach / litLenU, 0.0);
				vec2 litDv = vec2(0.0, litReach / litLenV);
				float litGu = dot(texture2D(u_skin, texcoord0 + litDu) - texture2D(u_skin, texcoord0 - litDu), litWeights);
				float litGv = dot(texture2D(u_skin, texcoord0 + litDv) - texture2D(u_skin, texcoord0 - litDv), litWeights);
				litSlope += (litGu * litDirU + litGv * litDirV) * (i == 0 ? 0.5 : 0.6);
			}
			// Alpha rises going inward, so the surface faces down the slope.
			litNormal = normalize(vec3(-litSlope * u_litParams.y * 1.6, 1.0));
		}

		vec2 litUv = gl_FragCoord.xy / u_litViewport;
		bool litUpright = u_litUpright > 0.5;
		if (litUpright) {
			// Standing on the ground: every column takes the light of the ground at its foot, just
			// inside the patch it stands on, which its own shadows leave alone (Shadows.js).
			litUv = clamp(vec2(gl_FragCoord.x, v_litBase + u_litLift) / u_litViewport, 0.0, 1.0);
		}
		vec3 litArriving = texture2D(u_litLight, litUv).rgb;
		float litSunVisible = 1.0;
		if (u_litShadow > 0.5) {
			// Walls' shadows fall on everything (rgb). Objects standing on the surface shadow
			// everything too, objects floating above it only what lies on it (u_litBack): both
			// come as brightnesses in the alpha channels.
			vec3 litLum = vec3(0.2126, 0.7152, 0.0722);
			vec2 litAt = u_litShadow > 1.5 && !litUpright ? clamp(u_litCenter / u_litViewport, 0.0, 1.0) : litUv;
			vec4 litKept = texture2D(u_litShadowed, litAt);
			float litKeptLum = dot(litKept.rgb, litLum);
			float litSeen = u_litBack > 0.5 ? litKept.a : texture2D(u_litLight, litAt).a;
			float litScale = clamp(litSeen / max(litKeptLum, 1e-4), 0.0, 1.0);
			if (u_litShadow > 1.5) {
				// One shadow for the whole sprite: how much of the light its centre gets.
				float litFree = dot(texture2D(u_litLight, litAt).rgb, litLum);
				litArriving *= clamp(litKeptLum * litScale / max(litFree, 1e-4), 0.0, 1.0);
			} else {
				litArriving = litKept.rgb * litScale;
			}
			if (u_litSunShadow > 0.5) {
				vec4 litSunHidden = clamp(texture2D(u_litSunMask, litAt), 0.0, 1.0);
				litSunVisible = (1.0 - litSunHidden.r) * (u_litBack > 0.5 ?
					(1.0 - litSunHidden.b) * (1.0 - litSunHidden.g) : 1.0 - litSunHidden.a);
			}
		}
		vec4 litToward = texture2D(u_litDir, litUv);
		float litLength = length(litToward.xyz);
		vec3 litL = litLength > 1e-4 ? litToward.xyz / litLength : vec3(0.0, 0.0, 1.0);
		vec3 litSunDir = u_litSunDir;
		if (litUpright) {
			// The light buffers hold directions on the ground (x, north, up); a sprite standing up
			// faces south, toward the viewer: its own frame is (x, up, south).
			litL = vec3(litL.x, litL.z, -litL.y);
			litSunDir = vec3(litSunDir.x, litSunDir.z, -litSunDir.y);
		}
		// 1 where one light dominates, toward 0 where lights from all sides cancel out.
		float litFocus = clamp(litLength / max(litToward.w, 1e-4), 0.0, 1.0);
		// Lying flat, a surface facing the viewer gets exactly the light under it. Standing up, it
		// wraps: lit from the front, dim but not black from above or the side, dark from behind.
		float litFacing = litUpright ?
			clamp((dot(litNormal, litL) + 0.45) / 1.45, 0.0, 1.0) * 1.25 :
			min(max(dot(litNormal, litL), 0.0) / max(litL.z, 0.3), 2.2);
		float litShade = mix(1.0, litFacing, litFocus);
		vec3 litAmbient = max(u_litAmbient + u_litSky * dot(litNormal, u_litUp) * 1.2, 0.0);

		// A thin sheen where an edge turns toward the light.
		float litEdge = 1.0 - litNormal.z;
		vec3 litHalf = normalize(litL + vec3(0.0, 0.0, 1.0));
		float litSheen = pow(max(dot(litNormal, litHalf), 0.0), 24.0) * litEdge * litFocus * u_litSpecular;

		float litSunFacing = litUpright ?
			clamp((dot(litNormal, litSunDir) + 0.45) / 1.45, 0.0, 1.0) * 1.25 :
			min(max(dot(litNormal, litSunDir), 0.0) / max(litSunDir.z, 0.3), 2.2);
		float litSunSheen = pow(max(dot(litNormal, normalize(litSunDir + vec3(0.0, 0.0, 1.0))), 0.0), 24.0) * litEdge * u_litSpecular;

		vec3 litBase = gl_FragColor.rgb;
		vec3 litLocal = litArriving * u_litLocal;
		vec3 litSun = u_litSun * litSunVisible;
		vec3 litColour = litBase * (litAmbient + litSun * litSunFacing + litLocal * litShade) +
			(litLocal * litSheen + litSun * litSunSheen) * gl_FragColor.a;
		gl_FragColor.rgb = mix(litBase, litColour, u_litParams.x) + litBase * u_litParams.z;
	}
	#endif // ENABLE_lit

	#ifdef ENABLE_ghost
	gl_FragColor *= u_ghost;
	#endif // ENABLE_ghost

	#ifdef DRAW_MODE_silhouette
	// Discard fully transparent pixels for stencil test
	if (gl_FragColor.a == 0.0) {
		discard;
	}
	// switch to u_silhouetteColor only AFTER the alpha test
	gl_FragColor = u_silhouetteColor;
	#else // DRAW_MODE_silhouette

	#ifdef DRAW_MODE_colorMask
	vec3 maskDistance = abs(gl_FragColor.rgb - u_colorMask);
	vec3 colorMaskTolerance = vec3(u_colorMaskTolerance, u_colorMaskTolerance, u_colorMaskTolerance);
	if (any(greaterThan(maskDistance, colorMaskTolerance)))
	{
		discard;
	}
	#endif // DRAW_MODE_colorMask
	#endif // DRAW_MODE_silhouette

	#ifdef DRAW_MODE_straightAlpha
	// Un-premultiply alpha.
	gl_FragColor.rgb /= gl_FragColor.a + epsilon;
	#endif

	#endif // !(defined(DRAW_MODE_line) || defined(DRAW_MODE_background))

	#ifdef DRAW_MODE_line
	// Maaaaagic antialiased-line-with-round-caps shader.

	// "along-the-lineness". This increases parallel to the line.
	// It goes from negative before the start point, to 0.5 through the start to the end, then ramps up again
	// past the end point.
	float d = ((v_texCoord.x - clamp(v_texCoord.x, 0.0, v_lineLength)) * 0.5) + 0.5;

	// Distance from (0.5, 0.5) to (d, the perpendicular coordinate). When we're in the middle of the line,
	// d will be 0.5, so the distance will be 0 at points close to the line and will grow at points further from it.
	// For the "caps", d will ramp down/up, giving us rounding.
	// See https://www.youtube.com/watch?v=PMltMdi1Wzg for a rough outline of the technique used to round the lines.
	float line = distance(vec2(0.5), vec2(d, v_texCoord.y)) * 2.0;
	// Expand out the line by its thickness.
	line -= ((v_lineThickness - 1.0) * 0.5);
	// Because "distance to the center of the line" decreases the closer we get to the line, but we want more opacity
	// the closer we are to the line, invert it.
	gl_FragColor = v_lineColor * clamp(1.0 - line, 0.0, 1.0);
	#endif // DRAW_MODE_line

	#ifdef DRAW_MODE_background
	gl_FragColor = u_backgroundColor;
	#endif
}
