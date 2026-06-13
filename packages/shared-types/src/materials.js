"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.woodSpeciesOptions = exports.TimberCategory = void 0;
var TimberCategory;
(function (TimberCategory) {
    TimberCategory["MDF"] = "mdf";
    TimberCategory["PLYWOOD"] = "plywood";
    TimberCategory["REDWOOD"] = "redwood";
    TimberCategory["WHITEWOOD"] = "whitewood";
})(TimberCategory || (exports.TimberCategory = TimberCategory = {}));
exports.woodSpeciesOptions = [
    { value: "pine", label: "Pine", density: 510 },
    { value: "oak", label: "Oak", density: 750 },
    { value: "sapele", label: "Sapele", density: 640 },
    { value: "accoya", label: "Accoya", density: 350 },
];
//# sourceMappingURL=materials.js.map