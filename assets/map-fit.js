/* Fit geographic track extents to the currently displayed map canvas,
 * in exactly the same zoom-0 Web Mercator units used by the renderer. */
(function(root){
 'use strict';
 function fitProjectedBounds(bounds,viewport){
  const width=Number(viewport.width),height=Number(viewport.height);
  const {left,right,top,bottom}=bounds;
  if(![width,height,left,right,top,bottom].every(Number.isFinite)||
      width<=0||height<=0)throw Error('Invalid map viewport or bounds.');
  const side=Math.min(26,Math.max(12,width*.045));
  const padding={
   left:side,right:side,
   top:viewport.mobile?Math.min(85,Math.max(45,height*.13)):Math.min(40,Math.max(16,height*.05)),
   bottom:viewport.mobile?Math.min(66,Math.max(40,height*.10)):Math.min(46,Math.max(18,height*.06))
  };
  const availableW=Math.max(1,width-padding.left-padding.right);
  const availableH=Math.max(1,height-padding.top-padding.bottom);
  const spanX=Math.abs(right-left),spanY=Math.abs(bottom-top);
  // Do not round subpixel world extents to 1: that zooms too far OUT.
  const rawZoom=Math.log2(Math.min(availableW/Math.max(spanX,1e-9),
    availableH/Math.max(spanY,1e-9)));
  const zoom=Math.max(2,Math.min(18.5,rawZoom));
  const scale=2**zoom;
  const focusX=padding.left+availableW/2,focusY=padding.top+availableH/2;
  return {
   zoom,
   centerX:(left+right)/2-(focusX-width/2)/scale,
   centerY:(top+bottom)/2-(focusY-height/2)/scale,
   padding
  };
 }
 const api={fitProjectedBounds};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 root.FlightMapFit=api;
})(typeof window!=='undefined'?window:globalThis);
