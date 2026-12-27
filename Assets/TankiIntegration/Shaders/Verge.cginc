#ifndef WARDEN_VERGE_INCLUDED
#define WARDEN_VERGE_INCLUDED

// Keep fully painted texels fixed. Break up only the transition, with two
// different scales of variation from the material samples already in hand.
half WardenEdge(half coverage, half fine, half broad)
{
    half relief = clamp((fine - .40) * .92 + (broad - .42) * .65, -.75, .75);
    return coverage + coverage * (1 - coverage) * relief;
}

// Thin, darker contact seam inside the road and a wider dusty outer lip.
// The two bands disappear away from the boundary and under distant mip levels.
half3 WardenVerge(half3 color, half bed, half grain, half detail)
{
    half band = 4 * bed * (1 - bed) * detail;
    half dust = band * (1 - bed) * (.12 + .21 * grain);
    half seam = band * bed * (.26 - .12 * grain);
    return color * (1 - seam + dust * half3(1.0, .86, .65));
}
#endif
